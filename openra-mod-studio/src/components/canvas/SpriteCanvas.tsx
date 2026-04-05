import { useRef, useEffect, useState, useCallback } from 'react';
import { useModStore } from '../../stores/modStore';
import { IconGenerator } from '../ai/IconGenerator';
import { parseShpTD } from '../../lib/sprite/shp-reader';
import { parsePalFile } from '../../lib/palette/reader';
import type { RGBAColor } from '../../lib/palette/types';
import type { ShpFile } from '../../lib/sprite/shp-reader';

const SCALE = 3;

// RA player color remap indices
const REMAP_START = 80;
const REMAP_END = 95;

const styles = {
	placeholder: { color: '#6c7086', fontSize: 14, textAlign: 'center' as const },
	container: {
		display: 'flex', flexDirection: 'column' as const,
		alignItems: 'center', gap: 10, padding: 12,
	},
	actorName: { fontSize: 18, fontWeight: 700, color: '#cdd6f4' },
	info: {
		fontSize: 11, color: '#a6adc8',
		display: 'flex', gap: 8, flexWrap: 'wrap' as const, justifyContent: 'center',
	},
	infoItem: { background: '#313244', padding: '2px 7px', borderRadius: 4 },
	canvas: {
		imageRendering: 'pixelated' as const, borderRadius: 4,
		border: '1px solid #313244',
		background: 'repeating-conic-gradient(#1e1e2e 0% 25%, #181825 0% 50%) 50% / 16px 16px',
	},
	controls: {
		display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: '#a6adc8',
	},
	btn: {
		background: '#313244', border: '1px solid #45475a', borderRadius: 3,
		color: '#cdd6f4', fontSize: 11, padding: '2px 7px', cursor: 'pointer',
	},
	frameSlider: { width: 120, accentColor: '#cba6f7' },
	colorRow: {
		display: 'flex', alignItems: 'center', gap: 8, fontSize: 11, color: '#7f849c',
	},
	colorInput: {
		width: 28, height: 20, border: '1px solid #45475a', borderRadius: 3,
		cursor: 'pointer', padding: 0, background: 'none',
	},
	notFound: { color: '#45475a', fontSize: 12, padding: 16, textAlign: 'center' as const },
};

/** Generate a 16-color ramp from a base hue */
function generateColorRamp(hexColor: string): RGBAColor[] {
	const r = parseInt(hexColor.slice(1, 3), 16);
	const g = parseInt(hexColor.slice(3, 5), 16);
	const b = parseInt(hexColor.slice(5, 7), 16);
	const ramp: RGBAColor[] = [];
	for (let i = 0; i < 16; i++) {
		const t = i / 15;
		// Darken to lighten ramp
		const factor = 0.3 + t * 1.4;
		ramp.push([
			Math.min(255, Math.round(r * factor)),
			Math.min(255, Math.round(g * factor)),
			Math.min(255, Math.round(b * factor)),
			255,
		]);
	}
	return ramp;
}

export function SpriteCanvas() {
	const { selectedActor, sequenceImages } = useModStore();
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const [shp, setShp] = useState<ShpFile | null>(null);
	const [basePalette, setBasePalette] = useState<RGBAColor[] | null>(null);
	const [playerColor, setPlayerColor] = useState('#b02020');
	const [currentFrame, setCurrentFrame] = useState(0);
	const [playing, setPlaying] = useState(false);
	const [spriteError, setSpriteError] = useState<string | null>(null);

	// Build effective palette with player color remap
	const palette = basePalette ? (() => {
		const pal = [...basePalette];
		const ramp = generateColorRamp(playerColor);
		for (let i = 0; i < 16; i++) {
			pal[REMAP_START + i] = ramp[i];
		}
		return pal;
	})() : null;

	// Load base palette once
	useEffect(() => {
		fetch('/api/palettes/ra')
			.then(r => r.json())
			.then(data => {
				// Prefer temperat.pal from content dir
				const palName = data.palettes?.find((p: string) => p === 'temperat.pal') ?? data.palettes?.[0];
				if (palName) return fetch(`/api/palette/ra/${palName}`);
				return null;
			})
			.then(r => r?.arrayBuffer())
			.then(buf => { if (buf) setBasePalette(parsePalFile(buf)); })
			.catch(() => {
				const pal: RGBAColor[] = [];
				for (let i = 0; i < 256; i++) pal.push([i, i, i, i === 0 ? 0 : 255]);
				setBasePalette(pal);
			});
	}, []);

	// Load sprite when actor changes - auto-play
	useEffect(() => {
		if (!selectedActor) { setShp(null); return; }
		const filename = selectedActor.bodyFilename ?? `${selectedActor.sequenceImageId}.shp`;
		setSpriteError(null);
		setCurrentFrame(0);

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
		canvas.width = frame.width;
		canvas.height = frame.height;
		const ctx = canvas.getContext('2d')!;
		const imageData = ctx.createImageData(frame.width, frame.height);
		const pixels = imageData.data;
		for (let i = 0; i < frame.data.length; i++) {
			const [r, g, b, a] = palette[frame.data[i]];
			const off = i * 4;
			pixels[off] = r; pixels[off + 1] = g; pixels[off + 2] = b; pixels[off + 3] = a;
		}
		ctx.putImageData(imageData, 0, 0);
	}, [shp, palette, currentFrame, playerColor]);

	// Animation loop
	useEffect(() => {
		if (!playing || !shp) return;
		const interval = setInterval(() => {
			setCurrentFrame(f => (f + 1) % shp.frames.length);
		}, 80);
		return () => clearInterval(interval);
	}, [playing, shp]);

	if (!selectedActor) {
		return <div style={styles.placeholder}>Select a unit from the tree to preview</div>;
	}

	const seqImage = sequenceImages.get(selectedActor.sequenceImageId);
	const sequences = seqImage?.sequences ?? [];

	return (
		<div style={styles.container}>
			<div style={styles.actorName}>{selectedActor.displayName}</div>
			<div style={styles.info}>
				<span style={styles.infoItem}>{selectedActor.id}</span>
				{selectedActor.cost !== null && <span style={styles.infoItem}>${selectedActor.cost}</span>}
				<span style={styles.infoItem}>{selectedActor.facings}f</span>
				<span style={styles.infoItem}>{sequences.length} seq</span>
				{selectedActor.health !== null && <span style={styles.infoItem}>HP {selectedActor.health}</span>}
			</div>

			{shp && (
				<>
					<canvas ref={canvasRef} style={{
						...styles.canvas, width: shp.width * SCALE, height: shp.height * SCALE,
					}} />
					<div style={styles.controls}>
						<button style={styles.btn} onClick={() => setCurrentFrame(f => (f - 1 + shp.frames.length) % shp.frames.length)}>&lt;</button>
						<button style={styles.btn} onClick={() => setPlaying(!playing)}>{playing ? '\u23F8' : '\u25B6'}</button>
						<button style={styles.btn} onClick={() => setCurrentFrame(f => (f + 1) % shp.frames.length)}>&gt;</button>
						<input type="range" min={0} max={shp.frames.length - 1} value={currentFrame}
							onChange={e => { setPlaying(false); setCurrentFrame(parseInt(e.target.value)); }}
							style={styles.frameSlider} />
						<span>{currentFrame + 1}/{shp.frames.length}</span>
						<span style={{ color: '#585b70' }}>{shp.width}x{shp.height}</span>
					</div>
					<div style={styles.colorRow}>
						<span>Player Color</span>
						<input type="color" value={playerColor} onChange={e => setPlayerColor(e.target.value)}
							style={styles.colorInput} />
						{['#b02020', '#2040b0', '#20a020', '#b0a020', '#b06020', '#8020b0'].map(c => (
							<div key={c} onClick={() => setPlayerColor(c)} style={{
								width: 14, height: 14, borderRadius: 2, background: c, cursor: 'pointer',
								border: playerColor === c ? '2px solid #cdd6f4' : '1px solid #45475a',
							}} />
						))}
					</div>
				</>
			)}

			{spriteError && (
				<div style={styles.notFound as React.CSSProperties}>
					{spriteError} not found in bits/ or content archives.
				</div>
			)}

			<IconGenerator />
		</div>
	);
}
