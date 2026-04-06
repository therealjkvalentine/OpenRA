export type AIProviderName = 'openai' | 'anthropic' | 'google' | 'stability' | 'replicate' | 'pixellab' | 'unknown';

export interface AIProvider {
	name: AIProviderName;
	displayName: string;
}

const PROVIDERS: Record<string, AIProvider> = {
	pixellab: { name: 'pixellab', displayName: 'PixelLab (Recommended)' },
	openai: { name: 'openai', displayName: 'OpenAI (DALL-E)' },
	anthropic: { name: 'anthropic', displayName: 'Anthropic (Claude)' },
	google: { name: 'google', displayName: 'Google (Gemini)' },
	stability: { name: 'stability', displayName: 'Stability AI' },
	replicate: { name: 'replicate', displayName: 'Replicate' },
	unknown: { name: 'unknown', displayName: 'Unknown Provider' },
};

/**
 * Auto-detect AI provider from API key prefix.
 */
export function detectProvider(apiKey: string): AIProvider {
	const key = apiKey.trim();
	if (key.startsWith('sk-ant-')) return PROVIDERS.anthropic;
	if (key.startsWith('sk-proj-') || (key.startsWith('sk-') && key.length > 40)) return PROVIDERS.openai;
	if (key.startsWith('r8_') || key.startsWith('r_')) return PROVIDERS.replicate;
	if (key.startsWith('key-')) return PROVIDERS.stability;
	if (key.startsWith('AIza') && key.length >= 39) return PROVIDERS.google;
	// PixelLab keys are UUIDs: 8-4-4-4-12 hex pattern
	if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(key)) return PROVIDERS.pixellab;
	return PROVIDERS.unknown;
}

/**
 * Generate a pixel art icon image via AI provider.
 * Returns a base64-encoded PNG data URL.
 */
export async function generateIcon(
	apiKey: string,
	provider: AIProvider,
	prompt: string,
	size: number = 64,
	referenceDataUrl?: string,
): Promise<string> {
	const styleGuide = `Generate pixel art in the style of Command & Conquer: Red Alert (1996). Requirements:
- Top-down isometric 3/4 bird's-eye view perspective
- Chunky visible square pixels with NO anti-aliasing or gradients
- Limited military color palette: olive green, dark green, tan/gold, brown, dark gray, black
- The final sprite will be scaled down to ${size}x${size} pixels so keep shapes simple and bold
- Transparent/empty background
- Shading uses only 2-3 shades per material surface
- Style should match a 1990s RTS game sprite`;

	const fullPrompt = `${styleGuide}\n\nGenerate: ${prompt}`;

	switch (provider.name) {
		case 'pixellab':
			return await generatePixelLab(apiKey, prompt, size, referenceDataUrl);
		case 'openai':
			return await generateOpenAI(apiKey, fullPrompt, size);
		case 'google':
			return await generateGemini(apiKey, fullPrompt, referenceDataUrl);
		default:
			throw new Error(`Provider ${provider.displayName} is not supported. Use PixelLab (recommended), OpenAI, or Google Gemini.`);
	}
}

async function generatePixelLab(
	apiKey: string,
	prompt: string,
	size: number,
	referenceDataUrl?: string,
): Promise<string> {
	const pixelSize = Math.max(32, size); // PixelLab minimum is 32x32

	// Use BitForge if reference image provided, otherwise PixFlux
	const endpoint = referenceDataUrl
		? 'https://api.pixellab.ai/v1/generate-image-bitforge'
		: 'https://api.pixellab.ai/v1/generate-image-pixflux';

	const body: Record<string, unknown> = {
		description: `${prompt}, top-down isometric view, dark pixel outlines, 1996 Command & Conquer Red Alert RTS game sprite`,
		image_size: { width: pixelSize, height: pixelSize },
		no_background: true,
	};

	if (referenceDataUrl) {
		const match = referenceDataUrl.match(/^data:[^;]+;base64,(.+)$/);
		if (match) {
			body.reference_image = { type: 'base64', base64: match[1] };
		}
	}

	const response = await fetch(endpoint, {
		method: 'POST',
		headers: {
			'Authorization': `Bearer ${apiKey}`,
			'Content-Type': 'application/json',
		},
		body: JSON.stringify(body),
	});

	if (!response.ok) {
		const error = await response.json();
		throw new Error(`PixelLab error: ${error.detail ?? response.statusText}`);
	}

	const data = await response.json();
	const imageB64 = data.image?.base64;
	if (!imageB64) throw new Error('PixelLab did not return an image');

	const mimeType = data.image?.type === 'png' ? 'image/png' : 'image/png';
	return `data:${mimeType};base64,${imageB64}`;
}

async function generateOpenAI(apiKey: string, prompt: string, size: number): Promise<string> {
	const response = await fetch('https://api.openai.com/v1/images/generations', {
		method: 'POST',
		headers: {
			'Content-Type': 'application/json',
			'Authorization': `Bearer ${apiKey}`,
		},
		body: JSON.stringify({
			model: 'dall-e-3',
			prompt,
			n: 1,
			size: '1024x1024', // DALL-E 3 minimum, we'll resize
			response_format: 'b64_json',
		}),
	});

	if (!response.ok) {
		const error = await response.json();
		throw new Error(`OpenAI error: ${error.error?.message ?? response.statusText}`);
	}

	const data = await response.json();
	const b64 = data.data[0].b64_json;
	return `data:image/png;base64,${b64}`;
}

async function generateGemini(apiKey: string, prompt: string, referenceDataUrl?: string): Promise<string> {
	const parts: Array<Record<string, unknown>> = [];

	// Add reference image if provided
	if (referenceDataUrl) {
		const match = referenceDataUrl.match(/^data:([^;]+);base64,(.+)$/);
		if (match) {
			parts.push({
				inlineData: { mimeType: match[1], data: match[2] },
			});
		}
	}

	parts.push({ text: (referenceDataUrl
		? 'This is a reference sprite from the game. Match this EXACT style, color palette, perspective, and level of detail. '
		: '') + prompt
	});

	const response = await fetch(
		`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent?key=${apiKey}`,
		{
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				contents: [{ parts }],
				generationConfig: { responseModalities: ['TEXT', 'IMAGE'] },
			}),
		},
	);

	if (!response.ok) {
		const error = await response.json();
		throw new Error(`Gemini error: ${error.error?.message ?? response.statusText}`);
	}

	const data = await response.json();
	const responseParts = data.candidates?.[0]?.content?.parts ?? [];

	for (const part of responseParts) {
		if (part.inlineData) {
			return `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
		}
	}

	throw new Error('Gemini did not return an image. Try a different prompt.');
}

// --- PixelLab structured API ---
// See https://api.pixellab.ai/v1/docs for full parameter reference.

export type PixelLabView = 'side' | 'low top-down' | 'high top-down';
export type PixelLabDirection = 'north' | 'north-east' | 'east' | 'south-east' | 'south' | 'south-west' | 'west' | 'north-west';
export type PixelLabOutline = 'single color black outline' | 'single color outline' | 'selective outline' | 'lineless';
export type PixelLabShading = 'flat' | 'basic' | 'medium' | 'detailed' | 'highly detailed';
export type PixelLabDetail = 'low detail' | 'medium detail' | 'highly detailed';

export interface GenerateSpriteOptions {
	prompt: string;
	size: number;
	view?: PixelLabView;
	direction?: PixelLabDirection;
	isometric?: boolean;
	noBackground?: boolean;
	outline?: PixelLabOutline;
	shading?: PixelLabShading;
	detail?: PixelLabDetail;
	/** Style reference image (base64 data URL). Triggers BitForge endpoint. */
	styleImage?: string;
	/** Style match strength 0-100 (BitForge only). Default: 60. */
	styleStrength?: number;
	/** Palette swatch image for color matching (base64 data URL). */
	colorImage?: string;
	seed?: number;
}

/**
 * Generate a sprite with full PixelLab structured parameters.
 * Uses PixFlux (text-only) or BitForge (with style reference).
 *
 * Recommended defaults for RA-style vehicles:
 *   view: 'high top-down', direction: 'east', isometric: true,
 *   outline: 'single color black outline', shading: 'basic', detail: 'low detail'
 */
export async function generateSprite(apiKey: string, opts: GenerateSpriteOptions): Promise<string> {
	const pixelSize = Math.max(32, opts.size);
	const usesBitForge = !!opts.styleImage;
	const endpoint = usesBitForge
		? 'https://api.pixellab.ai/v1/generate-image-bitforge'
		: 'https://api.pixellab.ai/v1/generate-image-pixflux';

	const body: Record<string, unknown> = {
		description: opts.prompt,
		image_size: { width: pixelSize, height: pixelSize },
		no_background: opts.noBackground ?? true,
	};

	if (opts.view) body.view = opts.view;
	if (opts.direction) body.direction = opts.direction;
	if (opts.isometric !== undefined) body.isometric = opts.isometric;
	if (opts.outline) body.outline = opts.outline;
	if (opts.shading) body.shading = opts.shading;
	if (opts.detail) body.detail = opts.detail;
	if (opts.seed !== undefined) body.seed = opts.seed;

	if (opts.styleImage) {
		const match = opts.styleImage.match(/^data:[^;]+;base64,(.+)$/);
		if (match) {
			body.style_image = { type: 'base64', base64: match[1] };
			body.style_strength = opts.styleStrength ?? 60;
		}
	}

	if (opts.colorImage) {
		const match = opts.colorImage.match(/^data:[^;]+;base64,(.+)$/);
		if (match) body.color_image = { type: 'base64', base64: match[1] };
	}

	const response = await fetch(endpoint, {
		method: 'POST',
		headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
		body: JSON.stringify(body),
	});

	if (!response.ok) {
		const error = await response.json();
		throw new Error(`PixelLab generate error: ${error.detail ?? response.statusText}`);
	}

	const data = await response.json();
	const imageB64 = data.image?.base64;
	if (!imageB64) throw new Error('PixelLab did not return an image');
	return `data:image/png;base64,${imageB64}`;
}

export interface RotateSpriteOptions {
	/** Source sprite (base64 data URL). */
	fromImage: string;
	size: number;
	fromDirection: PixelLabDirection;
	toDirection: PixelLabDirection;
	fromView?: PixelLabView;
	toView?: PixelLabView;
	isometric?: boolean;
	/** Palette swatch for color consistency. */
	colorImage?: string;
	seed?: number;
}

/**
 * Rotate a sprite between directions using PixelLab /rotate endpoint.
 * Maintains camera angle (view) across rotations.
 */
export async function rotateSprite(apiKey: string, opts: RotateSpriteOptions): Promise<string> {
	const match = opts.fromImage.match(/^data:[^;]+;base64,(.+)$/);
	if (!match) throw new Error('fromImage must be a base64 data URL');

	const body: Record<string, unknown> = {
		from_image: { type: 'base64', base64: match[1] },
		image_size: { width: opts.size, height: opts.size },
		from_direction: opts.fromDirection,
		to_direction: opts.toDirection,
	};

	if (opts.fromView) body.from_view = opts.fromView;
	if (opts.toView) body.to_view = opts.toView;
	if (opts.isometric !== undefined) body.isometric = opts.isometric;
	if (opts.seed !== undefined) body.seed = opts.seed;

	if (opts.colorImage) {
		const cm = opts.colorImage.match(/^data:[^;]+;base64,(.+)$/);
		if (cm) body.color_image = { type: 'base64', base64: cm[1] };
	}

	const response = await fetch('https://api.pixellab.ai/v1/rotate', {
		method: 'POST',
		headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
		body: JSON.stringify(body),
	});

	if (!response.ok) {
		const error = await response.json();
		throw new Error(`PixelLab rotate error (${opts.toDirection}): ${error.detail ?? response.statusText}`);
	}

	const data = await response.json();
	const imageB64 = data.image?.base64;
	if (!imageB64) throw new Error(`No image in rotate response for ${opts.toDirection}`);
	return `data:image/png;base64,${imageB64}`;
}

async function generateAnthropic(apiKey: string, prompt: string, size: number): Promise<string> {
	// Use Claude's image generation capability
	const response = await fetch('https://api.anthropic.com/v1/messages', {
		method: 'POST',
		headers: {
			'Content-Type': 'application/json',
			'x-api-key': apiKey,
			'anthropic-version': '2023-06-01',
			'anthropic-dangerous-direct-browser-access': 'true',
		},
		body: JSON.stringify({
			model: 'claude-sonnet-4-20250514',
			max_tokens: 1024,
			messages: [{
				role: 'user',
				content: prompt + '\n\nPlease generate this as a pixel art image.',
			}],
		}),
	});

	if (!response.ok) {
		const error = await response.json();
		throw new Error(`Anthropic error: ${error.error?.message ?? response.statusText}`);
	}

	const data = await response.json();
	// Extract image from response if present
	for (const block of data.content) {
		if (block.type === 'image') {
			return `data:${block.media_type};base64,${block.data}`;
		}
	}

	throw new Error('No image generated in response. Try using OpenAI with DALL-E for image generation.');
}
