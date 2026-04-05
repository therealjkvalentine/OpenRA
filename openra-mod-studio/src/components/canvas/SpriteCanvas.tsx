import { useRef, useEffect, useState, useCallback } from 'react';
import { useModStore } from '../../stores/modStore';
import { IconGenerator } from '../ai/IconGenerator';
import { parseShpTD } from '../../lib/sprite/shp-reader';
import { parsePalFile } from '../../lib/palette/reader';
import type { RGBAColor } from '../../lib/palette/types';
import type { ShpFile } from '../../lib/sprite/shp-reader';

const SCALE = 3;

const styles = {
	placeholder: {
		color: '#6c7086',
		fontSize: 14,
		textAlign: 'center' as const,
	},
	container: {
		display: 'flex',
		flexDirection: 'column' as const,
		alignItems: 'center',
		gap: 12,
		padding: 16,
	},
	actorName: {
		fontSize: 18,
		fontWeight: 700,
		color: '#cdd6f4',
	},
	info: {
		fontSize: 12,
		color: '#a6adc8',
		display: 'flex',
		gap: 12,
		flexWrap: 'wrap' as const,
		justifyContent: 'center',
	},
	infoItem: {
		background: '#313244',
		padding: '3px 8px',
		borderRadius: 4,
		fontSize: 11,
	},
	canvas: {
		imageRendering: 'pixelated' as const,
		borderRadius: 4,
		border: '1px solid #313244',
		background: 'repeating-conic-gradient(#1e1e2e 0% 25%, #181825 0% 50%) 50% / 16px 16px',
	},
	controls: {
		display: 'flex',
		alignItems: 'center',
		gap: 8,
		fontSize: 11,
		color: '#a6adc8',
	},
	btn: {
		background: '#313244',
		border: '1px solid #45475a',
		borderRadius: 3,
		color: '#cdd6f4',
		fontSize: 11,
		padding: '3px 8px',
		cursor: 'pointer',
	},
	frameSlider: {
		width: 160,
		accentColor: '#cba6f7',
	},
	notFound: {
		color: '#45475a',
		fontSize: 12,
		padding: 24,
		textAlign: 'center' as const,
	},
};

export function SpriteCanvas() {
	const { selectedActor, sequenceImages } = useModStore();
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const [shp, setShp] = useState<ShpFile | null>(null);
	const [palette, setPalette] = useState<RGBAColor[] | null>(null);
	const [currentFrame, setCurrentFrame] = useState(0);
	const [playing, setPlaying] = useState(false);
	const [spriteError, setSpriteError] = useState<string | null>(null);

	// Load palette once
	useEffect(() => {
		fetch('/api/palettes/ra')
			.then(r => r.json())
			.then(data => {
				if (data.palettes?.length > 0) {
					return fetch(`/api/palette/ra/${data.palettes[0]}`);
				}
				return null;
			})
			.then(r => r?.arrayBuffer())
			.then(buf => { if (buf) setPalette(parsePalFile(buf)); })
			.catch(() => {
				// Fallback: greyscale
				const pal: RGBAColor[] = [];
				for (let i = 0; i < 256; i++) pal.push([i, i, i, i === 0 ? 0 : 255]);
				setPalette(pal);
			});
	}, []);

	// Load sprite when actor changes
	useEffect(() => {
		if (!selectedActor) { setShp(null); return; }

		const filename = selectedActor.bodyFilename ?? `${selectedActor.sequenceImageId}.shp`;
		setSpriteError(null);
		setCurrentFrame(0);
		setPlaying(false);

		fetch(`/api/mod/ra/sprite/${filename}`)
			.then(r => {
				if (!r.ok) throw new Error(`Not in bits/`);
				return r.arrayBuffer();
			})
			.then(buf => {
				const parsed = parseShpTD(buf);
				setShp(parsed);
			})
			.catch(() => {
				setSpriteError(filename);
				setShp(null);
			});
	}, [selectedActor]);

	// Render frame to canvas
	useEffect(() => {
		if (!shp || !palette || !canvasRef.current) return;
		const canvas = canvasRef.current;
		const frame = shp.frames[currentFrame];
		if (!frame) return;

		canvas.width = frame.width;
		canvas.height = frame.height;
		const ctx = canvas.getContext('2d')!;
		const imageData = ctx.createImageData(frame.width, frame.height);
		const pixels = imageData.data;

		for (let i = 0; i < frame.data.length; i++) {
			const idx = frame.data[i];
			const [r, g, b, a] = palette[idx];
			const off = i * 4;
			pixels[off] = r;
			pixels[off + 1] = g;
			pixels[off + 2] = b;
			pixels[off + 3] = a;
		}

		ctx.putImageData(imageData, 0, 0);
	}, [shp, palette, currentFrame]);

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
				<span style={styles.infoItem}>{selectedActor.facings} facings</span>
				<span style={styles.infoItem}>{sequences.length} seq</span>
			</div>

			{shp && (
				<>
					<canvas
						ref={canvasRef}
						style={{
							...styles.canvas,
							width: shp.width * SCALE,
							height: shp.height * SCALE,
						}}
					/>
					<div style={styles.controls}>
						<button style={styles.btn} onClick={() => setCurrentFrame(f => (f - 1 + shp.frames.length) % shp.frames.length)}>
							&lt;
						</button>
						<button style={styles.btn} onClick={() => setPlaying(!playing)}>
							{playing ? 'Pause' : 'Play'}
						</button>
						<button style={styles.btn} onClick={() => setCurrentFrame(f => (f + 1) % shp.frames.length)}>
							&gt;
						</button>
						<input
							type="range"
							min={0}
							max={shp.frames.length - 1}
							value={currentFrame}
							onChange={e => { setPlaying(false); setCurrentFrame(parseInt(e.target.value)); }}
							style={styles.frameSlider}
						/>
						<span>{currentFrame + 1} / {shp.frames.length}</span>
						<span style={{ color: '#585b70' }}>{shp.width}x{shp.height}</span>
					</div>
				</>
			)}

			{spriteError && (
				<div style={styles.notFound as React.CSSProperties}>
					{spriteError} not in bits/ directory.
					<br />
					Original game sprites require installed content.
				</div>
			)}

			<IconGenerator />
		</div>
	);
}
