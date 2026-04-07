// PixelLab API — the only supported image generation provider.
// Get your API key at: https://www.pixellab.ai/pixellab-api
// Pricing & tiers: https://www.pixellab.ai/#checkout

export const PIXELLAB_API_KEY_URL = 'https://www.pixellab.ai/pixellab-api';
export const PIXELLAB_PRICING_URL = 'https://www.pixellab.ai/#checkout';

/**
 * Validate that a string looks like a PixelLab API key (UUID format).
 * PixelLab keys follow the pattern: 8-4-4-4-12 hex characters.
 */
export function isValidApiKey(apiKey: string): boolean {
	return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(apiKey.trim());
}

// --- Pricing & Cost Estimation ---
// Prices sourced from https://www.pixellab.ai/pixellab-api (April 2026).
// All values are estimated USD per API call.

export type PixelLabModel = 'pixflux' | 'bitforge' | 'inpaint' | 'rotate' | 'animate-skeleton' | 'estimate-skeleton';

export interface PixelLabTier {
	name: string;
	monthlyPrice: number;
	/** Total included generations per month. Free tier gets 40 fast + 5/day slow. */
	imagesPerMonth: number;
	/** Maximum image dimension (pixels). */
	maxSize: number;
	includesAnimation: boolean;
	/** Free tier gets 5 slower daily generations after initial 40. */
	dailySlowGenerations?: number;
}

export const TIERS: PixelLabTier[] = [
	{ name: 'Free Trial', monthlyPrice: 0, imagesPerMonth: 40, maxSize: 200, includesAnimation: false, dailySlowGenerations: 5 },
	{ name: 'Pixel Apprentice', monthlyPrice: 12, imagesPerMonth: 2000, maxSize: 320, includesAnimation: true },
	{ name: 'Pixel Artisan', monthlyPrice: 24, imagesPerMonth: 5000, maxSize: 400, includesAnimation: true },
	{ name: 'Pixel Architect', monthlyPrice: 50, imagesPerMonth: 10000, maxSize: 400, includesAnimation: true },
];

// Pricing tables: [pixelArea, priceUSD, priceWithTransparentBgUSD]
const PIXFLUX_PRICES: [number, number, number][] = [
	[64 * 64,   0.00793, 0.0084],
	[128 * 128, 0.00793, 0.00848],
	[320 * 320, 0.0101,  0.0101],
	[400 * 400, 0.0132,  0.0132],
];

const BITFORGE_PRICES: [number, number, number][] = [
	[32 * 32,   0.0071,  0.00734],
	[64 * 64,   0.00716, 0.00738],
	[128 * 128, 0.00797, 0.00821],
	[200 * 200, 0.01122, 0.01285],
];

const INPAINT_PRICES: [number, number, number][] = [
	[64 * 64,   0.00716, 0.00738],
	[128 * 128, 0.00797, 0.00821],
	[200 * 200, 0.01122, 0.01285],
];

const ROTATE_PRICES: [number, number, number][] = [
	[64 * 64,   0.01057, 0.01057],
	[128 * 128, 0.01091, 0.01091],
];

const ANIMATE_SKELETON_PRICES: [number, number, number][] = [
	[32 * 32,   0.0136,  0.0136],
	[64 * 64,   0.01433, 0.01433],
	[128 * 128, 0.01572, 0.01572],
];

const ESTIMATE_SKELETON_PRICES: [number, number, number][] = [
	[16 * 16,   0.00511, 0.00511],
	[64 * 64,   0.00513, 0.00513],
	[256 * 256, 0.00516, 0.00516],
];

const MODEL_PRICES: Record<PixelLabModel, [number, number, number][]> = {
	'pixflux': PIXFLUX_PRICES,
	'bitforge': BITFORGE_PRICES,
	'inpaint': INPAINT_PRICES,
	'rotate': ROTATE_PRICES,
	'animate-skeleton': ANIMATE_SKELETON_PRICES,
	'estimate-skeleton': ESTIMATE_SKELETON_PRICES,
};

export const MODEL_MAX_SIZE: Record<PixelLabModel, number> = {
	'pixflux': 400,
	'bitforge': 200,
	'inpaint': 200,
	'rotate': 128,
	'animate-skeleton': 128,
	'estimate-skeleton': 256,
};

export const MODEL_DISPLAY_NAMES: Record<PixelLabModel, string> = {
	'pixflux': 'Create Image (PixFlux)',
	'bitforge': 'Create Image with Style (BitForge)',
	'inpaint': 'Inpaint',
	'rotate': 'Rotate',
	'animate-skeleton': 'Animate with Skeleton',
	'estimate-skeleton': 'Estimate Skeleton',
};

function interpolatePrice(table: [number, number, number][], area: number, transparent: boolean): number {
	const col = transparent ? 2 : 1;
	if (area <= table[0][0]) return table[0][col];
	if (area >= table[table.length - 1][0]) return table[table.length - 1][col];

	for (let i = 0; i < table.length - 1; i++) {
		if (area >= table[i][0] && area <= table[i + 1][0]) {
			const t = (area - table[i][0]) / (table[i + 1][0] - table[i][0]);
			return table[i][col] + t * (table[i + 1][col] - table[i][col]);
		}
	}
	return table[table.length - 1][col];
}

export interface CostEstimate {
	/** Cost per single image API call (USD). */
	perImage: number;
	/** Total cost for the batch (USD). */
	total: number;
	/** Number of images in this estimate. */
	count: number;
	/** Model/endpoint used. */
	model: PixelLabModel;
	/** Image dimensions. */
	width: number;
	height: number;
	/** Whether this batch fits within the free tier's 40 fast generations. */
	fitsInFreeTier: boolean;
	/** Smallest paid tier that covers this volume and image size. */
	recommendedTier: PixelLabTier;
}

/**
 * Estimate the cost of PixelLab API calls.
 *
 * Prices are linearly interpolated between known breakpoints from the pricing page.
 * All prices are estimates in USD — actual billing may vary slightly.
 */
export function estimateCost(
	model: PixelLabModel,
	width: number,
	height: number,
	count: number = 1,
	transparent: boolean = true,
): CostEstimate {
	const table = MODEL_PRICES[model];
	const area = width * height;
	const perImage = interpolatePrice(table, area, transparent);
	const total = perImage * count;

	const fitsInFreeTier = count <= 40;
	const maxDim = Math.max(width, height);
	const recommendedTier = TIERS.find(t =>
		t.imagesPerMonth >= count && t.maxSize >= maxDim
	) ?? TIERS[TIERS.length - 1];

	return { perImage, total, count, model, width, height, fitsInFreeTier, recommendedTier };
}

/**
 * Estimate the total cost for the standard vehicle sprite pipeline:
 * 1 generate call + 7 rotate calls = 8 API calls per vehicle.
 */
export function estimateVehiclePipelineCost(
	size: number,
	hasReference: boolean = false,
	vehicleCount: number = 1,
): { generate: CostEstimate; rotate: CostEstimate; totalPerVehicle: number; grandTotal: number; totalCalls: number } {
	const generateModel: PixelLabModel = hasReference ? 'bitforge' : 'pixflux';
	const generate = estimateCost(generateModel, size, size, 1 * vehicleCount, true);
	const rotate = estimateCost('rotate', size, size, 7 * vehicleCount, false);
	const totalPerVehicle = generate.perImage + 7 * rotate.perImage;
	const grandTotal = totalPerVehicle * vehicleCount;
	const totalCalls = 8 * vehicleCount;

	return { generate, rotate, totalPerVehicle, grandTotal, totalCalls };
}

/**
 * Format a cost estimate as a human-readable string.
 */
export function formatCostEstimate(est: CostEstimate): string {
	const perImg = `$${est.perImage.toFixed(4)}`;
	const total = `$${est.total.toFixed(4)}`;
	const tier = est.fitsInFreeTier ? 'Free tier' : `${est.recommendedTier.name} ($${est.recommendedTier.monthlyPrice}/mo)`;
	return `${est.count}x ${MODEL_DISPLAY_NAMES[est.model]} ${est.width}x${est.height}: ${perImg}/image, ${total} total — ${tier}`;
}

// --- Error handling ---

function extractApiError(data: unknown, fallback: string): string {
	if (!data || typeof data !== 'object') return fallback;
	const obj = data as Record<string, unknown>;
	const detail = obj.detail;
	if (typeof detail === 'string') return detail;
	// FastAPI validation errors: [{ loc: [...], msg: "...", type: "..." }]
	if (Array.isArray(detail)) return detail.map(e => (e as Record<string, unknown>).msg ?? JSON.stringify(e)).join('; ');
	if (detail && typeof detail === 'object') return JSON.stringify(detail);
	if (typeof obj.message === 'string') return obj.message;
	if (typeof obj.error === 'string') return obj.error;
	return fallback;
}

// --- PixelLab Structured API Types ---

export type PixelLabView = 'side' | 'low top-down' | 'high top-down';
export type PixelLabDirection = 'north' | 'north-east' | 'east' | 'south-east' | 'south' | 'south-west' | 'west' | 'north-west';
export type PixelLabOutline = 'single color black outline' | 'single color outline' | 'selective outline' | 'lineless';
export type PixelLabShading = 'flat shading' | 'basic shading' | 'medium shading' | 'detailed shading' | 'highly detailed shading';
export type PixelLabDetail = 'low detail' | 'medium detail' | 'highly detailed';

// --- Image Generation ---

/**
 * Generate a pixel art icon via PixelLab.
 * Returns a base64-encoded PNG data URL.
 *
 * Uses BitForge when a reference image is provided, otherwise PixFlux.
 */
export async function generateIcon(
	apiKey: string,
	prompt: string,
	size: number = 64,
	referenceDataUrl?: string,
): Promise<string> {
	if (!isValidApiKey(apiKey)) {
		throw new Error(
			`Invalid API key format. PixelLab keys are UUIDs (e.g. 12345678-abcd-1234-abcd-123456789abc).\n` +
			`Get your key at: ${PIXELLAB_API_KEY_URL}`
		);
	}

	const pixelSize = Math.max(32, size);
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
		const error = await response.json().catch(() => ({}));
		throw new Error(`PixelLab error: ${extractApiError(error, response.statusText)}`);
	}

	const data = await response.json();
	const imageB64 = data.image?.base64;
	if (!imageB64) throw new Error('PixelLab did not return an image');

	return `data:image/png;base64,${imageB64}`;
}

// --- Image resizing ---

/**
 * Resize a base64 data URL to target dimensions using nearest-neighbor (pixelated).
 * PixelLab requires style_image to match the generation image_size exactly.
 * Returns raw base64 (no data: prefix) or null if the input is invalid.
 */
async function resizeDataUrlToTarget(dataUrl: string, width: number, height: number): Promise<string | null> {
	const match = dataUrl.match(/^data:[^;]+;base64,(.+)$/);
	if (!match) return null;

	// If running in a browser with Canvas API
	if (typeof document !== 'undefined') {
		return new Promise<string | null>((resolve) => {
			const img = new Image();
			img.onload = () => {
				const canvas = document.createElement('canvas');
				canvas.width = width;
				canvas.height = height;
				const ctx = canvas.getContext('2d')!;
				ctx.imageSmoothingEnabled = false; // nearest-neighbor for pixel art
				ctx.drawImage(img, 0, 0, width, height);
				const result = canvas.toDataURL('image/png');
				const b64 = result.match(/^data:[^;]+;base64,(.+)$/);
				resolve(b64 ? b64[1] : null);
			};
			img.onerror = () => resolve(null);
			img.src = dataUrl;
		});
	}

	// Non-browser fallback: pass through raw base64
	return match[1];
}

// --- Structured Sprite Generation ---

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
	/** Initial/source image for img2img (base64 data URL). BitForge only. */
	initImage?: string;
	/** Init image influence 1-999 (BitForge only). Default: 300. Lower=looser, higher=more faithful. */
	initImageStrength?: number;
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
	const usesBitForge = !!opts.styleImage || !!opts.initImage;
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
		const resized = await resizeDataUrlToTarget(opts.styleImage, pixelSize, pixelSize);
		if (resized) {
			body.style_image = { type: 'base64', base64: resized };
			body.style_strength = opts.styleStrength ?? 60;
		}
	}

	if (opts.initImage) {
		const resized = await resizeDataUrlToTarget(opts.initImage, pixelSize, pixelSize);
		if (resized) {
			body.init_image = { type: 'base64', base64: resized };
			body.init_image_strength = opts.initImageStrength ?? 300;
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
		const error = await response.json().catch(() => ({}));
		throw new Error(`PixelLab error: ${extractApiError(error, response.statusText)}`);
	}

	const data = await response.json();
	const imageB64 = data.image?.base64;
	if (!imageB64) throw new Error('PixelLab did not return an image');
	return `data:image/png;base64,${imageB64}`;
}

// --- Sprite Rotation ---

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
		const error = await response.json().catch(() => ({}));
		throw new Error(`PixelLab rotate error (${opts.toDirection}): ${extractApiError(error, response.statusText)}`);
	}

	const data = await response.json();
	const imageB64 = data.image?.base64;
	if (!imageB64) throw new Error(`No image in rotate response for ${opts.toDirection}`);
	return `data:image/png;base64,${imageB64}`;
}
