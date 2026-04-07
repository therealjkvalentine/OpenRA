import { useRef, useEffect, useState } from 'react';
import { useModStore } from '../../stores/modStore';
import { IconGenerator } from '../ai/IconGenerator';
import { SpriteEditor } from './SpriteEditor';
import { parseShpTD } from '../../lib/sprite/shp-reader';
import { encodeShpTD } from '../../lib/sprite/shp-writer';
import { parsePalFile } from '../../lib/palette/reader';
import { applyPlayerColorRemap, RA_PRESET_COLORS, RA_DEFAULT_COLOR } from '../../lib/palette/color-remap';
import type { RGBAColor } from '../../lib/palette/types';
import type { ShpFile } from '../../lib/sprite/shp-reader';
import type { SequenceEntry } from '../../lib/mod/types';

const SCALE = 3;

export function SpriteCanvas() {
	const { selectedActor, sequenceImages } = useModStore();
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const [sprites, setSprites] = useState<Map<string, ShpFile>>(new Map());
	const [basePalette, setBasePalette] = useState<RGBAColor[] | null>(null);
	const [playerColor, setPlayerColor] = useState(RA_DEFAULT_COLOR);
	const [showColorPicker, setShowColorPicker] = useState(false);
	const [currentFrame, setCurrentFrame] = useState(0);
	const [playing, setPlaying] = useState(false);
	const [spriteError, setSpriteError] = useState<string | null>(null);
	const [activeSeqName, setActiveSeqName] = useState('idle');
	const [editMode, setEditMode] = useState(false);
	const [editedFrames, setEditedFrames] = useState<Map<number, Uint8Array>>(new Map());
	const [saving, setSaving] = useState(false);
	const [saveMsg, setSaveMsg] = useState<string | null>(null);

	const palette = basePalette
		? (playerColor ? applyPlayerColorRemap(basePalette, playerColor) : basePalette)
		: null;

	// Get sequence info for current actor
	const seqImage = selectedActor ? sequenceImages.get(selectedActor.sequenceImageId) : null;
	const sequences = seqImage?.sequences ?? [];
	const activeSeq = sequences.find(s => s.name === activeSeqName) ?? sequences.find(s => s.name === 'idle');
	const turretSeq = sequences.find(s => s.name === 'turret');

	// Load palette once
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

	// Load all sprite files for the current actor
	useEffect(() => {
		if (!selectedActor || !seqImage) { setSprites(new Map()); return; }
		setSpriteError(null); setCurrentFrame(0); setActiveSeqName('idle');
		setEditMode(false); setEditedFrames(new Map()); setSaveMsg(null);

		// Collect unique filenames across all sequences
		const filenames = new Set<string>();
		const defaults = seqImage.rawNode.children.find(c => c.key === 'Defaults');
		const defaultFile = defaults?.children.find(c => c.key === 'Filename')?.value;
		if (defaultFile) filenames.add(defaultFile);
		for (const seq of seqImage.sequences) {
			if (seq.filename) filenames.add(seq.filename);
		}
		// Also try the image id as filename
		filenames.add(`${selectedActor.sequenceImageId}.shp`);

		const loaded = new Map<string, ShpFile>();
		const promises = Array.from(filenames).map(async (fn) => {
			try {
				const res = await fetch(`/api/mod/ra/sprite/${fn}`);
				if (res.ok) {
					const buf = await res.arrayBuffer();
					loaded.set(fn, parseShpTD(buf));
				}
			} catch { /* skip */ }
		});

		Promise.all(promises).then(() => {
			setSprites(loaded);
			if (loaded.size > 0) setPlaying(true);
			else setSpriteError(selectedActor.sequenceImageId + '.shp');
		});
	}, [selectedActor, seqImage]);

	// Render composited frame (body + turret overlay)
	useEffect(() => {
		if (!palette || !canvasRef.current || sprites.size === 0 || !activeSeq) return;

		const bodyFile = activeSeq.filename ?? `${selectedActor!.sequenceImageId}.shp`;
		const bodyShp = sprites.get(bodyFile);
		if (!bodyShp) return;

		const canvas = canvasRef.current;
		const w = bodyShp.width;
		const h = bodyShp.height;
		canvas.width = w; canvas.height = h;
		const ctx = canvas.getContext('2d')!;
		const imageData = ctx.createImageData(w, h);
		const px = imageData.data;

		// Calculate body frame index
		// Use sequence Length if specified, otherwise facings count, otherwise 1 (single frame)
		const bodyStart = activeSeq.start;
		let bodyFrameCount: number;
		if (activeSeq.length !== null) {
			// Length: * means all remaining frames
			bodyFrameCount = activeSeq.length === -1 ? (bodyShp.frames.length - bodyStart) : activeSeq.length;
		} else if (activeSeq.facings > 1) {
			bodyFrameCount = activeSeq.facings;
		} else {
			// No length, no facings: single frame (default for buildings/static sequences)
			bodyFrameCount = 1;
		}
		const bodyFrameIdx = bodyStart + (currentFrame % Math.max(1, bodyFrameCount));
		const bodyFrame = bodyShp.frames[Math.min(bodyFrameIdx, bodyShp.frames.length - 1)];

		// Use edited frame data if available, otherwise original
		const bodyPixels = editedFrames.get(bodyFrameIdx) ?? bodyFrame?.data;

		if (bodyPixels) {
			for (let i = 0; i < bodyPixels.length; i++) {
				const [r, g, b, a] = palette[bodyPixels[i]];
				const o = i * 4;
				px[o] = r; px[o+1] = g; px[o+2] = b; px[o+3] = a;
			}
		}

		// Overlay additional layers on the idle view:
		// - turret sequence for turreted units (tanks, AA guns)
		// - build-top sequence for buildings (factory doors, roofs)
		if (activeSeqName === 'idle') {
			const overlaySeqs = [turretSeq, sequences.find(s => s.name === 'build-top')].filter(Boolean);
			for (const overlaySrc of overlaySeqs) {
				const overlay = overlaySrc!;
				const overlayFile = overlay.filename ?? bodyFile;
				const overlayShp = sprites.get(overlayFile);
				if (!overlayShp) continue;
				const overlayFc = calcFrameCount(overlay, overlayShp);
				const overlayFrameIdx = overlay.start + (currentFrame % Math.max(1, overlayFc));
				const overlayFrame = overlayShp.frames[Math.min(overlayFrameIdx, overlayShp.frames.length - 1)];
				if (overlayFrame && overlayFrame.data.length === bodyFrame?.data.length) {
					for (let i = 0; i < overlayFrame.data.length; i++) {
						const idx = overlayFrame.data[i];
						if (idx === 0) continue; // transparent
						const [r, g, b, a] = palette[idx];
						const o = i * 4;
						px[o] = r; px[o+1] = g; px[o+2] = b; px[o+3] = a;
					}
				}
			}
		}

		ctx.putImageData(imageData, 0, 0);
	}, [sprites, palette, currentFrame, playerColor, activeSeq, activeSeqName, turretSeq, editedFrames]);

	// Animation timing
	useEffect(() => {
		if (!playing || sprites.size === 0 || !activeSeq) return;
		const bodyFile = activeSeq.filename ?? `${selectedActor!.sequenceImageId}.shp`;
		const bodyShp = sprites.get(bodyFile);
		if (!bodyShp) return;
		const fc = calcFrameCount(activeSeq, bodyShp);
		if (fc <= 1) { setPlaying(false); return; } // Don't animate single frames
		const tickMs = activeSeq.tick !== 40 ? activeSeq.tick : (fc <= 4 ? 500 : fc <= 16 ? 200 : 80);
		const interval = setInterval(() => {
			setCurrentFrame(f => (f + 1) % fc);
		}, tickMs);
		return () => clearInterval(interval);
	}, [playing, sprites, activeSeq]);

	if (!selectedActor) {
		return <div style={{ color: '#8a7e6b', fontSize: 14, textAlign: 'center' }}>Select a unit from the tree to preview</div>;
	}

	// Calculate frame count for display
	const bodyFile = activeSeq?.filename ?? `${selectedActor.sequenceImageId}.shp`;
	const bodyShp = sprites.get(bodyFile ?? '');
	const frameCount = activeSeq && bodyShp ? calcFrameCount(activeSeq, bodyShp) : 0;

	// Calculate actual frame index for edit mode
	const bodyStart = activeSeq?.start ?? 0;
	const editFrameIdx = bodyStart + (currentFrame % Math.max(1, frameCount));
	const editFrameData = bodyShp
		? (editedFrames.get(editFrameIdx) ?? bodyShp.frames[Math.min(editFrameIdx, bodyShp.frames.length - 1)]?.data)
		: null;

	const handleEditClose = (edited: Uint8Array | null) => {
		if (edited) {
			setEditedFrames(prev => {
				const next = new Map(prev);
				next.set(editFrameIdx, edited);
				return next;
			});
		}
		setEditMode(false);
	};

	const handleSaveShp = async () => {
		if (!bodyShp || editedFrames.size === 0) return;
		setSaving(true); setSaveMsg(null);
		try {
			// Build complete frame array with edits merged in
			const allFrames = bodyShp.frames.map((frame, idx) =>
				editedFrames.get(idx) ?? frame.data
			);
			const shpBuffer = encodeShpTD(bodyShp.width, bodyShp.height, allFrames);
			const res = await fetch(`/api/mod/ra/sprite/${bodyFile}`, {
				method: 'PUT',
				headers: { 'Content-Type': 'application/octet-stream' },
				body: shpBuffer,
			});
			if (res.ok) {
				const data = await res.json();
				setSaveMsg(`Saved ${data.path} (${data.bytes} bytes)`);
				setEditedFrames(new Map()); // Clear edits after save
			} else {
				const err = await res.json().catch(() => ({ error: res.statusText }));
				setSaveMsg(`Save failed: ${err.error}`);
			}
		} catch (err) {
			setSaveMsg(`Save failed: ${err}`);
		} finally {
			setSaving(false);
		}
	};

	// Edit mode: show sprite editor
	if (editMode && palette && editFrameData && bodyShp) {
		return (
			<div style={{
				display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8,
				padding: 12, overflowY: 'auto', maxHeight: '100%', width: '100%',
			}}>
				<div style={{ fontSize: 18, fontWeight: 700, color: '#e8dcc8' }}>{selectedActor.displayName}</div>
				<div style={{ fontSize: 11, color: '#a89880' }}>
					<span style={tag}>Frame {currentFrame + 1}/{frameCount}</span>
				</div>
				<SpriteEditor
					frameData={editFrameData}
					width={bodyShp.width}
					height={bodyShp.height}
					palette={palette}
					onClose={handleEditClose}
				/>
			</div>
		);
	}

	return (
		<div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, padding: 12 }}>
			<div style={{ fontSize: 18, fontWeight: 700, color: '#e8dcc8' }}>{selectedActor.displayName}</div>
			<div style={{ fontSize: 11, color: '#a89880', display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
				<span style={tag}>{selectedActor.id}</span>
				{selectedActor.cost !== null && <span style={tag}>${selectedActor.cost}</span>}
				{selectedActor.health !== null && <span style={tag}>HP {selectedActor.health}</span>}
			</div>

			{/* Sequence selector */}
			{sequences.length > 1 && (
				<div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', justifyContent: 'center' }}>
					{sequences.filter(s => s.name !== 'icon').map(seq => (
						<button key={seq.name} onClick={() => { setActiveSeqName(seq.name); setCurrentFrame(0); }}
							style={{
								...seqBtn,
								background: activeSeqName === seq.name ? '#6b3030' : '#3a2020',
								color: activeSeqName === seq.name ? '#e8dcc8' : '#8a7e6b',
							}}>
							{seq.name}
							{seq.name === 'idle' && turretSeq ? '+turret' : ''}
							{seq.name === 'idle' && sequences.find(s => s.name === 'build-top') ? '+top' : ''}
						</button>
					))}
				</div>
			)}

			{bodyShp && (
				<>
					{/* Scoped range slider styling */}
					<style>{`
						input[type="range"].sprite-scrub {
							-webkit-appearance: none; appearance: none;
							height: 6px; border-radius: 3px; outline: none; cursor: pointer;
							background: #4a2828;
						}
						input[type="range"].sprite-scrub::-webkit-slider-runnable-track {
							height: 6px; border-radius: 3px; background: #4a2828;
						}
						input[type="range"].sprite-scrub::-webkit-slider-thumb {
							-webkit-appearance: none; width: 12px; height: 12px;
							border-radius: 50%; background: #6b3030; margin-top: -3px; cursor: pointer;
						}
						input[type="range"].sprite-scrub::-moz-range-track {
							height: 6px; border-radius: 3px; background: #4a2828;
						}
						input[type="range"].sprite-scrub::-moz-range-thumb {
							width: 12px; height: 12px; border: none;
							border-radius: 50%; background: #6b3030; cursor: pointer;
						}
						input[type="range"].sprite-scrub::-moz-range-progress {
							height: 6px; border-radius: 3px; background: #6b3030;
						}
					`}</style>
					<div style={{ minHeight: bodyShp.height * SCALE + 4, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
						<canvas ref={canvasRef} style={{
							imageRendering: 'pixelated', borderRadius: 4,
							border: '1px solid #4a3030',
							background: 'repeating-conic-gradient(#1a1410 0% 25%, #201810 0% 50%) 50% / 16px 16px',
							width: bodyShp.width * SCALE, height: bodyShp.height * SCALE,
						}} />
					</div>

					<div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: '#8a7e6b' }}>
						<button style={btn} onClick={() => setCurrentFrame(f => (f - 1 + frameCount) % frameCount)}>&lt;</button>
						<button style={btn} onClick={() => setPlaying(!playing)}>{playing ? '\u23F8' : '\u25B6'}</button>
						<button style={btn} onClick={() => setCurrentFrame(f => (f + 1) % frameCount)}>&gt;</button>
						<input type="range" className="sprite-scrub" min={0} max={Math.max(0, frameCount - 1)} value={currentFrame}
							onChange={e => { setPlaying(false); setCurrentFrame(parseInt(e.target.value)); }}
							style={{ width: 100 }} />
						<span style={{ color: '#6b5a48', minWidth: 42, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{currentFrame + 1}/{frameCount}</span>
						<span style={{ color: '#4a3e30', minWidth: 40, textAlign: 'right' }}>{bodyShp.width}x{bodyShp.height}</span>
						{palette && (
							<button style={{ ...btn, background: '#2a3040', borderColor: '#3a4a6a', color: '#a8c0d8' }}
								onClick={() => { setPlaying(false); setEditMode(true); }}>
								Edit
							</button>
						)}
					</div>

					{/* Save / status bar */}
					{editedFrames.size > 0 && (
						<div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11 }}>
							<span style={{ color: '#d4a843' }}>{editedFrames.size} frame{editedFrames.size > 1 ? 's' : ''} edited</span>
							<button onClick={handleSaveShp} disabled={saving}
								style={{ ...btn, background: '#2a4a2a', borderColor: '#3a6a3a', color: '#a8d8a8', opacity: saving ? 0.5 : 1 }}>
								{saving ? 'Saving...' : 'Save SHP'}
							</button>
							{saveMsg && <span style={{ color: saveMsg.startsWith('Saved') ? '#a8d8a8' : '#f38b8b', fontSize: 10 }}>{saveMsg}</span>}
						</div>
					)}

					<div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11, color: '#8a7e6b', position: 'relative' }}>
						<span>Player Color</span>
						<div onClick={() => setShowColorPicker(!showColorPicker)} style={{
							width: 22, height: 22, borderRadius: 3,
							background: playerColor ? `#${playerColor}` : 'linear-gradient(135deg, #f7d779, #927541)',
							border: '2px solid #4a3030', cursor: 'pointer',
						}} />
						<span style={{ fontSize: 10, color: '#6b5a48' }}>{playerColor ? `#${playerColor}` : ''}</span>
						{showColorPicker && (
							<div style={{
								position: 'absolute', top: 30, left: 0, zIndex: 100,
								background: '#2a1c1c', border: '1px solid #5a3838', borderRadius: 6,
								padding: 8, display: 'flex', flexDirection: 'column', gap: 6,
								boxShadow: '0 8px 24px rgba(0,0,0,0.5)',
							}}>
								<div onClick={() => { setPlayerColor(''); setShowColorPicker(false); }} style={{
									padding: '4px 8px', borderRadius: 3, cursor: 'pointer', fontSize: 10,
									background: !playerColor ? '#5a3838' : 'transparent', color: '#e8dcc8',
								}}>Original (no remap)</div>
								<div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 3 }}>
									{RA_PRESET_COLORS.map(c => (
										<div key={c} onClick={() => { setPlayerColor(c); setShowColorPicker(false); }} style={{
											width: 26, height: 26, borderRadius: 3, background: `#${c}`, cursor: 'pointer',
											border: playerColor === c ? '2px solid #e8dcc8' : '1px solid #5a3838',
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
				<div style={{ color: '#6b5a48', fontSize: 12, padding: 16, textAlign: 'center' }}>
					{spriteError} not found.
				</div>
			)}

			<IconGenerator />
		</div>
	);
}

function calcFrameCount(seq: SequenceEntry, shp: ShpFile): number {
	if (seq.length !== null) {
		return seq.length === -1 ? (shp.frames.length - seq.start) : seq.length;
	}
	if (seq.facings > 1) return seq.facings;
	return 1; // Default: single frame for static sequences
}

const tag = { background: '#3a2020', padding: '2px 7px', borderRadius: 4, fontSize: 11, color: '#c8b8a0' } as const;
const btn = {
	background: '#3a2020', border: '1px solid #5a3838', borderRadius: 3,
	color: '#e8dcc8', fontSize: 11, padding: '2px 7px', cursor: 'pointer',
} as const;
const seqBtn = {
	border: '1px solid #5a3838', borderRadius: 3,
	fontSize: 10, padding: '2px 8px', cursor: 'pointer',
} as const;
