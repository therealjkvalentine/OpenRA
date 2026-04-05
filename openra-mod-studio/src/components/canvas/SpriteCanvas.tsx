import { useRef, useEffect, useState } from 'react';
import { useModStore } from '../../stores/modStore';
import { IconGenerator } from '../ai/IconGenerator';
import { parseShpTD } from '../../lib/sprite/shp-reader';
import { parsePalFile } from '../../lib/palette/reader';
import { applyPlayerColorRemap, RA_PRESET_COLORS, RA_DEFAULT_COLOR } from '../../lib/palette/color-remap';
import type { RGBAColor } from '../../lib/palette/types';
import type { ShpFile } from '../../lib/sprite/shp-reader';

const SCALE = 3;

export function SpriteCanvas() {
	const { selectedActor, sequenceImages } = useModStore();
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const [shp, setShp] = useState<ShpFile | null>(null);
	const [basePalette, setBasePalette] = useState<RGBAColor[] | null>(null);
	const [playerColor, setPlayerColor] = useState(RA_DEFAULT_COLOR);
	const [showColorPicker, setShowColorPicker] = useState(false);
	const [currentFrame, setCurrentFrame] = useState(0);
	const [playing, setPlaying] = useState(false);
	const [spriteError, setSpriteError] = useState<string | null>(null);

	// Apply engine-accurate player color remap (empty string = no remap, show original gold)
	const palette = basePalette
		? (playerColor ? applyPlayerColorRemap(basePalette, playerColor) : basePalette)
		: null;

	// Load base palette once
	useEffect(() => {
		fetch('/api/palettes/ra').then(r => r.json()).then(data => {
			const palName = data.palettes?.find((p: string) => p === 'temperat.pal') ?? data.palettes?.[0];
			if (palName) return fetch(`/api/palette/ra/${palName}`);
			return null;
		}).then(r => r?.arrayBuffer()).then(buf => {
			if (buf) setBasePalette(parsePalFile(buf));
		}).catch(() => {
			const pal: RGBAColor[] = [];
			for (let i = 0; i < 256; i++) pal.push([i, i, i, i === 0 ? 0 : 255]);
			setBasePalette(pal);
		});
	}, []);

	// Load sprite on actor change - auto-play
	useEffect(() => {
		if (!selectedActor) { setShp(null); return; }
		const filename = selectedActor.bodyFilename ?? `${selectedActor.sequenceImageId}.shp`;
		setSpriteError(null); setCurrentFrame(0);
		fetch(`/api/mod/ra/sprite/${filename}`)
			.then(r => { if (!r.ok) throw new Error('not found'); return r.arrayBuffer(); })
			.then(buf => { setShp(parseShpTD(buf)); setPlaying(true); })
			.catch(() => { setSpriteError(filename); setShp(null); setPlaying(false); });
	}, [selectedActor]);

	// Render frame
	useEffect(() => {
		if (!shp || !palette || !canvasRef.current) return;
		const frame = shp.frames[currentFrame];
		if (!frame) return;
		const canvas = canvasRef.current;
		canvas.width = frame.width; canvas.height = frame.height;
		const ctx = canvas.getContext('2d')!;
		const imageData = ctx.createImageData(frame.width, frame.height);
		const px = imageData.data;
		for (let i = 0; i < frame.data.length; i++) {
			const [r, g, b, a] = palette[frame.data[i]];
			const o = i * 4;
			px[o] = r; px[o+1] = g; px[o+2] = b; px[o+3] = a;
		}
		ctx.putImageData(imageData, 0, 0);
	}, [shp, palette, currentFrame, playerColor]);

	// Animation: buildings (few frames) run slower
	useEffect(() => {
		if (!playing || !shp) return;
		const frameCount = shp.frames.length;
		// Buildings typically have very few frames; slow them down
		const tickMs = frameCount <= 4 ? 500 : frameCount <= 16 ? 200 : 80;
		const interval = setInterval(() => {
			setCurrentFrame(f => (f + 1) % frameCount);
		}, tickMs);
		return () => clearInterval(interval);
	}, [playing, shp]);

	if (!selectedActor) {
		return <div style={{ color: '#6c7086', fontSize: 14, textAlign: 'center' }}>Select a unit from the tree to preview</div>;
	}

	const seqImage = sequenceImages.get(selectedActor.sequenceImageId);
	const sequences = seqImage?.sequences ?? [];

	return (
		<div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, padding: 12 }}>
			<div style={{ fontSize: 18, fontWeight: 700, color: '#cdd6f4' }}>{selectedActor.displayName}</div>
			<div style={{ fontSize: 11, color: '#a6adc8', display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
				<span style={tag}>{selectedActor.id}</span>
				{selectedActor.cost !== null && <span style={tag}>${selectedActor.cost}</span>}
				<span style={tag}>{selectedActor.facings}f</span>
				<span style={tag}>{sequences.length} seq</span>
				{selectedActor.health !== null && <span style={tag}>HP {selectedActor.health}</span>}
			</div>

			{shp && (
				<>
					<canvas ref={canvasRef} style={{
						imageRendering: 'pixelated', borderRadius: 4, border: '1px solid #313244',
						background: 'repeating-conic-gradient(#1e1e2e 0% 25%, #181825 0% 50%) 50% / 16px 16px',
						width: shp.width * SCALE, height: shp.height * SCALE,
					}} />

					{/* Frame controls - lower contrast progress */}
					<div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: '#7f849c' }}>
						<button style={btn} onClick={() => setCurrentFrame(f => (f - 1 + shp.frames.length) % shp.frames.length)}>&lt;</button>
						<button style={btn} onClick={() => setPlaying(!playing)}>{playing ? '\u23F8' : '\u25B6'}</button>
						<button style={btn} onClick={() => setCurrentFrame(f => (f + 1) % shp.frames.length)}>&gt;</button>
						<input type="range" min={0} max={shp.frames.length - 1} value={currentFrame}
							onChange={e => { setPlaying(false); setCurrentFrame(parseInt(e.target.value)); }}
							style={{ width: 100, accentColor: '#45475a' }} />
						<span style={{ color: '#585b70' }}>{currentFrame + 1}/{shp.frames.length}</span>
						<span style={{ color: '#45475a' }}>{shp.width}x{shp.height}</span>
					</div>

					{/* Player color - single swatch that opens picker */}
					<div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11, color: '#7f849c', position: 'relative' }}>
						<span>Player Color</span>
						<div onClick={() => setShowColorPicker(!showColorPicker)} style={{
							width: 22, height: 22, borderRadius: 3,
							background: playerColor ? `#${playerColor}` : 'linear-gradient(135deg, #f7d779, #927541)',
							border: '2px solid #45475a', cursor: 'pointer',
						}} />
						<span style={{ fontSize: 10, color: '#585b70' }}>{playerColor ? `#${playerColor}` : 'Original'}</span>
						{showColorPicker && (
							<div style={{
								position: 'absolute', top: 30, left: 0, zIndex: 100,
								background: '#2a2e28', border: '1px solid #4a4e42', borderRadius: 6,
								padding: 8, display: 'flex', flexDirection: 'column', gap: 6,
								boxShadow: '0 8px 24px rgba(0,0,0,0.5)',
							}}>
								{/* Original (no remap) */}
								<div onClick={() => { setPlayerColor(''); setShowColorPicker(false); }} style={{
									padding: '4px 8px', borderRadius: 3, cursor: 'pointer', fontSize: 10,
									background: playerColor === '' ? '#4a4e42' : 'transparent', color: '#c8c4b8',
								}}>
									Original (no remap)
								</div>
								<div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 3 }}>
									{RA_PRESET_COLORS.map(c => (
										<div key={c} onClick={() => { setPlayerColor(c); setShowColorPicker(false); }} style={{
											width: 26, height: 26, borderRadius: 3, background: `#${c}`, cursor: 'pointer',
											border: playerColor === c ? '2px solid #c8c4b8' : '1px solid #4a4e42',
										}} />
									))}
								</div>
								<input type="color" value={`#${playerColor || 'f7d779'}`}
									onChange={e => setPlayerColor(e.target.value.slice(1))}
									style={{ width: '100%', height: 24, border: 'none', cursor: 'pointer', borderRadius: 3 }} />
							</div>
						)}
					</div>
				</>
			)}

			{spriteError && (
				<div style={{ color: '#45475a', fontSize: 12, padding: 16, textAlign: 'center' }}>
					{spriteError} not found in bits/ or content archives.
				</div>
			)}

			<IconGenerator />
		</div>
	);
}

const tag = { background: '#313244', padding: '2px 7px', borderRadius: 4, fontSize: 11 } as const;
const btn = {
	background: '#313244', border: '1px solid #45475a', borderRadius: 3,
	color: '#cdd6f4', fontSize: 11, padding: '2px 7px', cursor: 'pointer',
} as const;
