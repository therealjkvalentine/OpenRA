import { useState, useRef, useCallback, useEffect } from 'react';
import { useModStore } from '../../stores/modStore';
import { isValidApiKey, generateSprite, estimateCost, PIXELLAB_API_KEY_URL, PIXELLAB_PRICING_URL } from '../../lib/ai/provider';
import type { PixelLabView, PixelLabDirection, PixelLabOutline, PixelLabShading, PixelLabDetail } from '../../lib/ai/provider';
import { quantizeToPalette, indexedToRGBA } from '../../lib/ai/quantizer';
import { parsePalFile } from '../../lib/palette/reader';
import type { ActorEntry } from '../../lib/mod/types';
import type { RGBAColor } from '../../lib/palette/types';

// --- Constants ---
const PIXELLAB_MIN_SIZE = 32;
const VIEW_OPTIONS: PixelLabView[] = ['high top-down', 'low top-down', 'side'];
const DIRECTION_OPTIONS: PixelLabDirection[] = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
const OUTLINE_OPTIONS: PixelLabOutline[] = ['single color black outline', 'single color outline', 'selective outline', 'lineless'];
const SHADING_OPTIONS: PixelLabShading[] = ['flat shading', 'basic shading', 'medium shading', 'detailed shading', 'highly detailed shading'];
const DETAIL_OPTIONS: PixelLabDetail[] = ['low detail', 'medium detail', 'highly detailed'];

// Defaults matching the proven generate-vehicle-sprite.py pipeline
const DEFAULT_VIEW: PixelLabView = 'high top-down';
const DEFAULT_DIRECTION: PixelLabDirection = 'south-west';
const DEFAULT_OUTLINE: PixelLabOutline = 'lineless';
const DEFAULT_SHADING: PixelLabShading = 'basic shading';
const DEFAULT_DETAIL: PixelLabDetail = 'low detail';
const DEFAULT_ISOMETRIC = true;
const DEFAULT_NO_BG = true;
const DEFAULT_STYLE_STRENGTH = 50;
const DEFAULT_INIT_STRENGTH = 300;

// SW frame in classic 32-frame Westwood layout (frame_map index for SW direction)
const SW_FRAME_INDEX = 13;

// --- Smart prompt builder ---
// Colors: RA sprites use warm tan/khaki as the base (player-remappable) color.
// Accents are black outlines, dark gray treads/shadows, occasional white highlights.
// Per-unit details kept minimal to avoid prompt bloat.

function buildAutoPrompt(actor: ActorEntry): string {
	const inherits = actor.inheritsFrom.join(' ').toLowerCase();
	const isTracked = inherits.includes('tracked');
	const nameLower = actor.displayName.toLowerCase();
	const queue = actor.queue?.toLowerCase() ?? '';

	if (queue === 'vehicle') {
		if (nameLower.includes('light') && nameLower.includes('tank'))
			return 'small light tank, tan body, short cannon turret, dark treads, C&C Red Alert pixel sprite';
		if (nameLower.includes('medium') && nameLower.includes('tank'))
			return 'medium tank, tan armored hull, long barrel turret, dark treads, C&C Red Alert pixel sprite';
		if (nameLower.includes('heavy') && nameLower.includes('tank'))
			return 'heavy tank, tan hull, dual barrel turret, wide dark treads, C&C Red Alert pixel sprite';
		if (nameLower.includes('mammoth'))
			return 'massive mammoth tank, tan hull, twin cannon barrels, missile pods, wide dark treads, C&C Red Alert pixel sprite';
		if (nameLower.includes('ranger') || nameLower.includes('jeep'))
			return 'open-top military jeep, tan body, gray seats, blue windshield, rear machine gun, black tires, C&C Red Alert pixel sprite';
		if (nameLower.includes('artillery') || nameLower.includes('arty'))
			return 'self-propelled artillery, tan chassis, long elevated howitzer barrel, dark treads, C&C Red Alert pixel sprite';
		if (nameLower.includes('apc') || nameLower.includes('transport'))
			return 'armored personnel carrier, boxy tan hull, dark treads, C&C Red Alert pixel sprite';
		if (nameLower.includes('harvester') || nameLower.includes('ore'))
			return 'ore harvester, large tan body, front scoop, boxy cargo bed, dark treads, C&C Red Alert pixel sprite';
		if (nameLower.includes('mcv') || nameLower.includes('construction'))
			return 'mobile construction vehicle, large tan body, crane on top, oversized dark treads, C&C Red Alert pixel sprite';
		if (nameLower.includes('v2'))
			return 'V2 rocket launcher, tan chassis, angled missile rail, dark treads, C&C Red Alert pixel sprite';
		if (nameLower.includes('radar') || nameLower.includes('jammer'))
			return 'radar jammer vehicle, tan body, radar dish on roof, dark treads, C&C Red Alert pixel sprite';
		if (nameLower.includes('gap'))
			return 'gap generator vehicle, tan body, dome emitter on top, dark treads, C&C Red Alert pixel sprite';
		if (nameLower.includes('flak'))
			return 'mobile flak truck, tan flatbed, quad AA gun, black tires, C&C Red Alert pixel sprite';
		if (nameLower.includes('demolition'))
			return 'demolition truck, tan cab, explosive barrel payload, black tires, C&C Red Alert pixel sprite';
		if (nameLower.includes('mad'))
			return 'MAD tank, tan hull, seismic device on top, dark treads, C&C Red Alert pixel sprite';
		if (nameLower.includes('chrono'))
			return 'chrono tank, tan hull, blue sensor dome, dark treads, C&C Red Alert pixel sprite';
		if (nameLower.includes('phase') || nameLower.includes('stnk'))
			return 'stealth APC, tan angular hull, dark treads, C&C Red Alert pixel sprite';
		// Generic vehicle
		const traction = isTracked ? 'dark treads' : 'black tires';
		return `${actor.displayName}, tan body, ${traction}, C&C Red Alert pixel sprite`;
	}

	if (queue === 'building' || queue === 'defense') {
		if (nameLower.includes('barracks')) return 'military barracks building, tan walls, small windows, C&C Red Alert pixel sprite';
		if (nameLower.includes('war factory')) return 'vehicle factory, tan hangar, dark bay doors, C&C Red Alert pixel sprite';
		if (nameLower.includes('power')) return 'power plant, tan building, gray cooling towers, C&C Red Alert pixel sprite';
		if (nameLower.includes('radar') || nameLower.includes('dome')) return 'radar dome, tan base, silver dish on top, C&C Red Alert pixel sprite';
		if (nameLower.includes('pillbox')) return 'concrete pillbox bunker, gray, gun slit, C&C Red Alert pixel sprite';
		if (nameLower.includes('turret') || nameLower.includes('gun')) return 'gun turret, rotating barrel on concrete base, C&C Red Alert pixel sprite';
		if (nameLower.includes('wall') || nameLower.includes('fence')) return 'concrete wall segment, gray, C&C Red Alert pixel sprite';
		if (nameLower.includes('tech')) return 'tech center, white building, antenna array, C&C Red Alert pixel sprite';
		if (nameLower.includes('helipad')) return 'helipad, concrete pad, painted H, C&C Red Alert pixel sprite';
		return `${actor.displayName}, tan and gray building, C&C Red Alert pixel sprite`;
	}

	// Infantry, aircraft, naval, etc.
	if (nameLower.includes('dog')) return 'attack dog, brown german shepherd, C&C Red Alert pixel sprite';
	if (nameLower.includes('tanya')) return 'commando woman, dual pistols, blonde, C&C Red Alert pixel sprite';
	if (nameLower.includes('engineer')) return 'engineer soldier, tan uniform, hard hat, C&C Red Alert pixel sprite';
	return `${actor.displayName}, C&C Red Alert pixel sprite`;
}

// --- Helpers ---

function readFileAsDataUrl(file: File): Promise<string> {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => resolve(reader.result as string);
		reader.onerror = () => reject(new Error('Failed to read file'));
		reader.readAsDataURL(file);
	});
}

function detectSpriteSize(): number {
	const canvas = document.querySelector('canvas') as HTMLCanvasElement;
	if (canvas && canvas.width > 0) return Math.max(canvas.width, canvas.height);
	return 32;
}

/**
 * Render the current sprite canvas as a LARGE opaque PNG for BitForge style reference.
 *
 * Key insight: BitForge needs enough pixel art detail to extract a style from.
 * A 24x24 sprite on a 32x32 dark canvas is mostly background — useless.
 * Instead, we render the sprite scaled up to fill 128x128 with nearest-neighbor,
 * giving BitForge ~25x more style pixels to analyze.
 */
const STYLE_REF_SIZE = 128;

function captureStyleReference(): string | null {
	const srcCanvas = document.querySelector('canvas') as HTMLCanvasElement;
	if (!srcCanvas || srcCanvas.width === 0) return null;

	const offscreen = document.createElement('canvas');
	offscreen.width = STYLE_REF_SIZE;
	offscreen.height = STYLE_REF_SIZE;
	const ctx = offscreen.getContext('2d')!;

	// Dark background matching game terrain
	ctx.fillStyle = '#2a2018';
	ctx.fillRect(0, 0, STYLE_REF_SIZE, STYLE_REF_SIZE);

	// Scale sprite to fill the canvas with nearest-neighbor (preserves pixel art)
	ctx.imageSmoothingEnabled = false;
	const scale = Math.floor(STYLE_REF_SIZE / Math.max(srcCanvas.width, srcCanvas.height));
	const sw = srcCanvas.width * scale;
	const sh = srcCanvas.height * scale;
	const ox = Math.floor((STYLE_REF_SIZE - sw) / 2);
	const oy = Math.floor((STYLE_REF_SIZE - sh) / 2);
	ctx.drawImage(srcCanvas, ox, oy, sw, sh);

	return offscreen.toDataURL('image/png');
}

// --- Compact image picker (click to replace, X to clear) ---

function ImageSlot({ label, hint, dataUrl, onUpload, onClear }: {
	label: string; hint: string;
	dataUrl: string | null;
	onUpload: (url: string) => void;
	onClear: () => void;
}) {
	const inputRef = useRef<HTMLInputElement>(null);
	const [dragging, setDragging] = useState(false);

	const handleFile = useCallback(async (file: File) => {
		if (!file.type.startsWith('image/')) return;
		onUpload(await readFileAsDataUrl(file));
	}, [onUpload]);

	if (dataUrl) {
		return (
			<div style={{ position: 'relative', display: 'inline-block' }}>
				<img src={dataUrl} alt={label} title={`${label} — click to replace`}
					onClick={() => inputRef.current?.click()}
					style={{
						width: 40, height: 40, borderRadius: 3, border: '1px solid #5a3838',
						imageRendering: 'pixelated', objectFit: 'contain', cursor: 'pointer',
						background: '#2a2018',
					}} />
				<button onClick={e => { e.stopPropagation(); onClear(); }} title="Remove"
					style={{
						position: 'absolute', top: -4, right: -4, width: 14, height: 14, borderRadius: 7,
						background: '#6b3030', border: '1px solid #5a3838', color: '#e8dcc8',
						fontSize: 9, lineHeight: '12px', cursor: 'pointer', padding: 0, textAlign: 'center',
					}}>&times;</button>
				<input ref={inputRef} type="file" accept="image/*" style={{ display: 'none' }}
					onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f); e.target.value = ''; }} />
			</div>
		);
	}

	return (
		<div style={{
				width: 40, height: 40, borderRadius: 3,
				border: `1px ${dragging ? 'solid #c8a060' : 'dashed #5a3838'}`,
				background: dragging ? '#3a2020' : '#2a1c1c',
				display: 'flex', alignItems: 'center', justifyContent: 'center',
				cursor: 'pointer', fontSize: 16, color: '#6b5a48',
			}}
			title={`${label} — ${hint}`}
			onClick={() => inputRef.current?.click()}
			onDragOver={e => { e.preventDefault(); setDragging(true); }}
			onDragLeave={() => setDragging(false)}
			onDrop={e => { e.preventDefault(); setDragging(false); const f = e.dataTransfer.files[0]; if (f) handleFile(f); }}>
			+
			<input ref={inputRef} type="file" accept="image/*" style={{ display: 'none' }}
				onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f); e.target.value = ''; }} />
		</div>
	);
}

// --- Styles ---

const sty = {
	container: { padding: 16, borderTop: '1px solid #4a3030' },
	title: { fontSize: 13, fontWeight: 700, color: '#c8b8a0', marginBottom: 12 },
	section: { marginBottom: 10 },
	label: { fontSize: 11, color: '#8a7e6b', marginBottom: 4, display: 'block' },
	keyHeader: {
		display: 'flex', justifyContent: 'space-between', alignItems: 'baseline',
		fontSize: 11, color: '#8a7e6b', marginBottom: 4,
	},
	input: {
		width: '100%', padding: '6px 8px', background: '#3a2020', boxSizing: 'border-box' as const,
		border: '1px solid #5a3838', borderRadius: 4, color: '#e8dcc8', fontSize: 12, outline: 'none',
	},
	textarea: {
		width: '100%', padding: '6px 8px', background: '#3a2020', boxSizing: 'border-box' as const,
		border: '1px solid #5a3838', borderRadius: 4, color: '#e8dcc8', fontSize: 12,
		outline: 'none', resize: 'vertical' as const, minHeight: 90, fontFamily: 'inherit',
	},
	select: {
		width: '100%', padding: '4px 6px', background: '#3a2020', boxSizing: 'border-box' as const,
		border: '1px solid #5a3838', borderRadius: 4, color: '#e8dcc8', fontSize: 11, outline: 'none',
	},
	settingsGrid: { display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px 10px', marginTop: 8 },
	settingLabel: { fontSize: 10, color: '#6b5a48', marginBottom: 2, display: 'block' },
	checkboxRow: { display: 'flex', alignItems: 'center', gap: 8, fontSize: 11, color: '#e8dcc8', marginTop: 2 },
	link: { color: '#c8a060', fontSize: 11, textDecoration: 'none' },
	validBadge: { fontSize: 10, color: '#8a9a60' },
	invalidBadge: { fontSize: 10, color: '#c06050' },
	costBox: { fontSize: 10, color: '#8a7e6b', background: '#2a1c1c', borderRadius: 4, padding: '6px 8px', marginTop: 8 },
	costFree: { color: '#8a9a60' },
	costPaid: { color: '#c8a060' },
	button: { padding: '8px 16px', borderRadius: 4, border: '1px solid #5a3838', fontSize: 12, fontWeight: 600, cursor: 'pointer' },
	generateBtn: { background: '#6b3030', color: '#e8dcc8' },
	disabledBtn: { background: '#3a2020', color: '#6b5a48', cursor: 'not-allowed' },
	previewLabel: { fontSize: 10, color: '#6b5a48', marginTop: 4 },
	canvas: {
		border: '1px solid #4a3030', borderRadius: 4, imageRendering: 'pixelated' as const,
		background: 'repeating-conic-gradient(#1a1410 0% 25%, #201810 0% 50%) 50% / 16px 16px',
	},
	error: { color: '#c06050', fontSize: 11, marginTop: 8, wordBreak: 'break-word' as const },
	status: { color: '#8a7e6b', fontSize: 11, marginTop: 8 },
	settingsToggle: { fontSize: 11, color: '#c8a060', cursor: 'pointer', background: 'none', border: 'none', padding: 0, marginTop: 4 },
	refsRow: { display: 'flex', gap: 12, alignItems: 'flex-start' },
	refSlot: { display: 'flex', flexDirection: 'column' as const, alignItems: 'center', gap: 3 },
	refSlotLabel: { fontSize: 9, color: '#6b5a48', textAlign: 'center' as const },
};

// --- Component ---

export function IconGenerator() {
	const { selectedActor } = useModStore();

	const [apiKey, setApiKey] = useState(() => localStorage.getItem('openra-mod-studio-api-key') ?? '');
	const [keyValid, setKeyValid] = useState(false);
	const [prompt, setPrompt] = useState('');
	const [promptInitialized, setPromptInitialized] = useState<string | null>(null);

	const [detectedSize, setDetectedSize] = useState(32);
	const [sizeOverride, setSizeOverride] = useState<number | null>(null);

	const [view, setView] = useState<PixelLabView>(DEFAULT_VIEW);
	const [direction, setDirection] = useState<PixelLabDirection>(DEFAULT_DIRECTION);
	const [isometric, setIsometric] = useState(DEFAULT_ISOMETRIC);
	const [noBackground, setNoBackground] = useState(DEFAULT_NO_BG);
	const [outline, setOutline] = useState<PixelLabOutline>(DEFAULT_OUTLINE);
	const [shading, setShading] = useState<PixelLabShading>(DEFAULT_SHADING);
	const [detail, setDetail] = useState<PixelLabDetail>(DEFAULT_DETAIL);
	const [styleStrength, setStyleStrength] = useState(DEFAULT_STYLE_STRENGTH);
	const [initStrength, setInitStrength] = useState(DEFAULT_INIT_STRENGTH);
	const [showSettings, setShowSettings] = useState(false);

	const [styleDataUrl, setStyleDataUrl] = useState<string | null>(null);
	const [initDataUrl, setInitDataUrl] = useState<string | null>(null);

	const [generating, setGenerating] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [resultDataUrl, setResultDataUrl] = useState<string | null>(null);
	const [palette, setPalette] = useState<RGBAColor[] | null>(null);

	const resultCanvasRef = useRef<HTMLCanvasElement>(null);

	useEffect(() => {
		const valid = isValidApiKey(apiKey);
		setKeyValid(valid);
		if (apiKey.trim().length > 0) localStorage.setItem('openra-mod-studio-api-key', apiKey);
	}, [apiKey]);

	useEffect(() => {
		fetch('/api/palettes/ra')
			.then(r => r.json())
			.then(data => { if (data.palettes?.length > 0) return fetch(`/api/palette/ra/${data.palettes[0]}`); return null; })
			.then(r => r?.arrayBuffer())
			.then(buf => { if (buf) setPalette(parsePalFile(buf)); })
			.catch(() => {
				const fallback: RGBAColor[] = [];
				for (let i = 0; i < 256; i++) fallback.push([i, i, i, i === 0 ? 0 : 255]);
				setPalette(fallback);
			});
	}, []);

	// Auto-fill prompt on actor change
	useEffect(() => {
		if (selectedActor && selectedActor.id !== promptInitialized) {
			setPrompt(buildAutoPrompt(selectedActor));
			setPromptInitialized(selectedActor.id);
			setSizeOverride(null);
			setInitDataUrl(null);
			setResultDataUrl(null);
			setStyleDataUrl(null);
		}
	}, [selectedActor, promptInitialized]);

	// Detect sprite size and auto-capture style ref once canvas renders
	useEffect(() => {
		if (!selectedActor) return;
		let cancelled = false;
		let attempts = 0;
		const tryCapture = () => {
			if (cancelled) return;
			attempts++;
			const sz = detectSpriteSize();
			if (sz > 0) {
				setDetectedSize(sz);
				const ref = captureStyleReference();
				if (ref) setStyleDataUrl(ref);
			} else if (attempts < 15) {
				setTimeout(tryCapture, 200);
			}
		};
		setTimeout(tryCapture, 300);
		return () => { cancelled = true; };
	}, [selectedActor]);

	const size = sizeOverride ?? Math.max(PIXELLAB_MIN_SIZE, detectedSize);
	const needsDownscale = detectedSize < PIXELLAB_MIN_SIZE;
	const usesBitForge = !!styleDataUrl || !!initDataUrl;
	const model = usesBitForge ? 'bitforge' as const : 'pixflux' as const;
	const costEst = estimateCost(model, size, size, 1, noBackground);

	const handleGenerate = useCallback(async () => {
		if (!keyValid || !apiKey || !prompt) return;
		setGenerating(true);
		setError(null);

		try {
			const dataUrl = await generateSprite(apiKey, {
				prompt, size, view, direction, isometric, noBackground, outline, shading, detail,
				styleImage: styleDataUrl ?? undefined,
				styleStrength,
				initImage: initDataUrl ?? undefined,
				initImageStrength: initStrength,
			});

			const img = new Image();
			img.onload = () => {
				const canvas = resultCanvasRef.current;
				if (!canvas) return;
				const w = img.naturalWidth;
				const h = img.naturalHeight;
				canvas.width = w;
				canvas.height = h;
				const ctx = canvas.getContext('2d')!;
				ctx.imageSmoothingEnabled = false;
				ctx.drawImage(img, 0, 0);

				if (palette) {
					const imageData = ctx.getImageData(0, 0, w, h);
					const indices = quantizeToPalette(imageData.data, w, h, palette);
					const quantizedRGBA = indexedToRGBA(indices, palette);
					const qData = ctx.createImageData(w, h);
					qData.data.set(quantizedRGBA);
					ctx.putImageData(qData, 0, 0);
				}
				setResultDataUrl(canvas.toDataURL('image/png'));
			};
			img.src = dataUrl;
		} catch (err) {
			setError(String(err instanceof Error ? err.message : err));
		} finally {
			setGenerating(false);
		}
	}, [apiKey, keyValid, prompt, size, view, direction, isometric, noBackground, outline, shading, detail, palette, styleDataUrl, styleStrength, initDataUrl, initStrength]);

	if (!selectedActor) return null;

	const previewScale = size <= 48 ? 4 : size <= 96 ? 3 : 2;

	return (
		<div style={sty.container}>
			<div style={sty.title}>AI Sprite Generator</div>

			{/* API Key */}
			<div style={sty.section}>
				<div style={sty.keyHeader}>
					<span>
						PixelLab API Key{' '}
						<a href={PIXELLAB_API_KEY_URL} target="_blank" rel="noopener noreferrer" style={sty.link}>(Get your key)</a>
					</span>
					{apiKey.trim().length > 0 && (
						<span style={keyValid ? sty.validBadge : sty.invalidBadge}>
							{keyValid ? 'PixelLab key detected' : 'Invalid key format'}
						</span>
					)}
				</div>
				<input style={sty.input} type="password"
					placeholder="12345678-abcd-1234-abcd-123456789abc"
					value={apiKey} onChange={e => setApiKey(e.target.value)} />
				{!apiKey.trim() && (
					<div style={{ ...sty.status, marginTop: 4 }}>
						Powered by <a href={PIXELLAB_PRICING_URL} target="_blank" rel="noopener noreferrer" style={sty.link}>PixelLab</a>
						{' '}&mdash; free tier includes 40 generations, no credit card required.
					</div>
				)}
			</div>

			{/* Prompt */}
			<div style={sty.section}>
				<label style={sty.label}>Prompt</label>
				<textarea style={sty.textarea} value={prompt}
					onChange={e => setPrompt(e.target.value)}
					placeholder="Describe the sprite to generate..." />
			</div>

			{/* Reference images — click to replace, X to clear, no capture buttons */}
			<div style={sty.section}>
				<label style={sty.label}>
					Reference Images
					<span style={{ fontSize: 9, color: '#6b5a48' }}> (uses BitForge when set)</span>
				</label>
				<div style={sty.refsRow}>
					<div style={sty.refSlot}>
						<ImageSlot label="Style" hint="Art style to match"
							dataUrl={styleDataUrl} onUpload={setStyleDataUrl}
							onClear={() => setStyleDataUrl(null)} />
						<div style={sty.refSlotLabel}>Style</div>
					</div>
					<div style={sty.refSlot}>
						<ImageSlot label="Source" hint="What to draw (photo/sketch)"
							dataUrl={initDataUrl} onUpload={setInitDataUrl}
							onClear={() => setInitDataUrl(null)} />
						<div style={sty.refSlotLabel}>Source</div>
					</div>
				</div>
			</div>

			{/* Settings toggle */}
			<button style={sty.settingsToggle} onClick={() => setShowSettings(!showSettings)}>
				{showSettings ? '\u25BE Hide' : '\u25B8 Show'} generation settings
			</button>

			{showSettings && (
				<div style={sty.settingsGrid}>
					<div>
						<label style={sty.settingLabel}>Size (px)</label>
						<select style={sty.select} value={sizeOverride ?? ''} onChange={e => setSizeOverride(e.target.value === '' ? null : Number(e.target.value))}>
							<option value="">Auto ({size}x{size})</option>
							{[32, 48, 64, 96, 128].filter(v => v !== size).map(v =>
								<option key={v} value={v}>{v}x{v}</option>
							)}
						</select>
					</div>
					<div>
						<label style={sty.settingLabel}>View</label>
						<select style={sty.select} value={view} onChange={e => setView(e.target.value as PixelLabView)}>
							{VIEW_OPTIONS.map(v => <option key={v} value={v}>{v}</option>)}
						</select>
					</div>
					<div>
						<label style={sty.settingLabel}>Direction</label>
						<select style={sty.select} value={direction} onChange={e => setDirection(e.target.value as PixelLabDirection)}>
							{DIRECTION_OPTIONS.map(v => <option key={v} value={v}>{v}</option>)}
						</select>
					</div>
					<div>
						<label style={sty.settingLabel}>Outline</label>
						<select style={sty.select} value={outline} onChange={e => setOutline(e.target.value as PixelLabOutline)}>
							{OUTLINE_OPTIONS.map(v => <option key={v} value={v}>{v}</option>)}
						</select>
					</div>
					<div>
						<label style={sty.settingLabel}>Shading</label>
						<select style={sty.select} value={shading} onChange={e => setShading(e.target.value as PixelLabShading)}>
							{SHADING_OPTIONS.map(v => <option key={v} value={v}>{v}</option>)}
						</select>
					</div>
					<div>
						<label style={sty.settingLabel}>Detail</label>
						<select style={sty.select} value={detail} onChange={e => setDetail(e.target.value as PixelLabDetail)}>
							{DETAIL_OPTIONS.map(v => <option key={v} value={v}>{v}</option>)}
						</select>
					</div>
					{styleDataUrl && (
						<div style={{ gridColumn: '1 / -1' }}>
							<label style={sty.settingLabel}>Style Strength: {styleStrength}%</label>
							<input type="range" min={0} max={100} value={styleStrength}
								onChange={e => setStyleStrength(Number(e.target.value))}
								style={{ width: '100%', accentColor: '#6b3030' }} />
						</div>
					)}
					{initDataUrl && (
						<div style={{ gridColumn: '1 / -1' }}>
							<label style={sty.settingLabel}>Source Strength: {initStrength} <span style={{ color: '#4a3e30' }}>(1=loose, 999=faithful)</span></label>
							<input type="range" min={1} max={999} value={initStrength}
								onChange={e => setInitStrength(Number(e.target.value))}
								style={{ width: '100%', accentColor: '#6b3030' }} />
						</div>
					)}
					<div style={{ gridColumn: '1 / -1' }}>
						<div style={sty.checkboxRow}>
							<label style={{ cursor: 'pointer' }}>
								<input type="checkbox" checked={isometric} onChange={e => setIsometric(e.target.checked)}
									style={{ accentColor: '#6b3030' }} /> Isometric
							</label>
							<label style={{ cursor: 'pointer' }}>
								<input type="checkbox" checked={noBackground} onChange={e => setNoBackground(e.target.checked)}
									style={{ accentColor: '#6b3030' }} /> Transparent BG
							</label>
						</div>
					</div>
				</div>
			)}

			{/* Cost estimate */}
			<div style={sty.costBox}>
				Est. cost: <strong style={{ color: '#c8b8a0' }}>${costEst.perImage.toFixed(4)}</strong>/image
				{' '}({size}x{size} {usesBitForge ? 'BitForge' : 'PixFlux'})
				{' '}&mdash;{' '}
				<span style={costEst.fitsInFreeTier ? sty.costFree : sty.costPaid}>
					{costEst.fitsInFreeTier ? 'Covered by free tier' : `Needs ${costEst.recommendedTier.name} ($${costEst.recommendedTier.monthlyPrice}/mo)`}
				</span>
				{needsDownscale && !sizeOverride && (
					<span style={{ display: 'block', marginTop: 2, color: '#6b5a48' }}>
						Sprite is {detectedSize}x{detectedSize} &mdash; generating at {size}x{size} (API min), will need downscale
					</span>
				)}
			</div>

			<button
				style={{ ...sty.button, ...(generating || !keyValid ? sty.disabledBtn : sty.generateBtn), marginTop: 8 }}
				onClick={handleGenerate} disabled={generating || !keyValid}>
				{generating ? 'Generating...' : 'Generate Sprite'}
			</button>

			{error && <div style={sty.error}>{error}</div>}

			<canvas ref={resultCanvasRef} style={{ display: 'none' }} />

			{resultDataUrl && (
				<div style={{ textAlign: 'center', marginTop: 12 }}>
					<img src={resultDataUrl} alt="Generated sprite"
						style={{ ...sty.canvas, width: size * previewScale, height: size * previewScale, imageRendering: 'pixelated' }} />
					<div style={sty.previewLabel}>Generated ({size}x{size})</div>
				</div>
			)}

			{!palette && (
				<div style={sty.status}>
					Palette not loaded &mdash; install game content for palette-accurate preview.
				</div>
			)}
		</div>
	);
}
