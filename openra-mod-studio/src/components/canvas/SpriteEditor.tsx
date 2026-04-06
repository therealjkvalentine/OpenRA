import { useRef, useState, useEffect, useCallback } from 'react';
import type { RGBAColor } from '../../lib/palette/types';

type Tool = 'pencil' | 'eraser' | 'eyedropper';

interface SpriteEditorProps {
	frameData: Uint8Array;
	width: number;
	height: number;
	palette: RGBAColor[];
	onClose: (editedData: Uint8Array | null) => void;
}

const MAX_UNDO = 50;

export function SpriteEditor({ frameData, width, height, palette, onClose }: SpriteEditorProps) {
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const pixelData = useRef(new Uint8Array(frameData));
	const isPainting = useRef(false);
	const [tool, setTool] = useState<Tool>('pencil');
	const [selectedColor, setSelectedColor] = useState(1);
	const [undoStack, setUndoStack] = useState<Uint8Array[]>([]);
	const [redoStack, setRedoStack] = useState<Uint8Array[]>([]);
	const [, forceRender] = useState(0); // trigger re-renders for undo/redo button state

	const scale = Math.max(4, Math.min(12, Math.floor(400 / Math.max(width, height))));

	const renderFrame = useCallback(() => {
		const canvas = canvasRef.current;
		if (!canvas) return;
		canvas.width = width;
		canvas.height = height;
		const ctx = canvas.getContext('2d')!;
		const imageData = ctx.createImageData(width, height);
		const px = imageData.data;
		const data = pixelData.current;
		for (let i = 0; i < data.length; i++) {
			const [r, g, b, a] = palette[data[i]];
			const o = i * 4;
			px[o] = r; px[o + 1] = g; px[o + 2] = b; px[o + 3] = a;
		}
		ctx.putImageData(imageData, 0, 0);
	}, [width, height, palette]);

	useEffect(() => { renderFrame(); }, [renderFrame]);

	const getPixelCoord = (e: React.MouseEvent<HTMLCanvasElement>): [number, number] => {
		const rect = canvasRef.current!.getBoundingClientRect();
		const x = Math.floor((e.clientX - rect.left) / rect.width * width);
		const y = Math.floor((e.clientY - rect.top) / rect.height * height);
		return [Math.max(0, Math.min(width - 1, x)), Math.max(0, Math.min(height - 1, y))];
	};

	const applyTool = (x: number, y: number) => {
		const idx = y * width + x;
		if (tool === 'pencil') {
			pixelData.current[idx] = selectedColor;
			renderFrame();
		} else if (tool === 'eraser') {
			pixelData.current[idx] = 0;
			renderFrame();
		} else if (tool === 'eyedropper') {
			setSelectedColor(pixelData.current[idx]);
			setTool('pencil');
		}
	};

	const pushUndo = () => {
		setUndoStack(prev => {
			const next = [...prev, new Uint8Array(pixelData.current)];
			return next.length > MAX_UNDO ? next.slice(-MAX_UNDO) : next;
		});
		setRedoStack([]);
	};

	const undo = useCallback(() => {
		setUndoStack(prev => {
			if (prev.length === 0) return prev;
			const snapshot = prev[prev.length - 1];
			setRedoStack(r => [...r, new Uint8Array(pixelData.current)]);
			pixelData.current = new Uint8Array(snapshot);
			renderFrame();
			return prev.slice(0, -1);
		});
	}, [renderFrame]);

	const redo = useCallback(() => {
		setRedoStack(prev => {
			if (prev.length === 0) return prev;
			const snapshot = prev[prev.length - 1];
			setUndoStack(u => [...u, new Uint8Array(pixelData.current)]);
			pixelData.current = new Uint8Array(snapshot);
			renderFrame();
			return prev.slice(0, -1);
		});
	}, [renderFrame]);

	const onMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
		e.preventDefault();
		pushUndo();
		isPainting.current = true;
		applyTool(...getPixelCoord(e));
	};

	const onMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
		if (!isPainting.current) return;
		applyTool(...getPixelCoord(e));
	};

	const onMouseUp = () => { isPainting.current = false; };
	const onMouseLeave = () => { isPainting.current = false; };

	// Keyboard shortcuts
	useEffect(() => {
		const handler = (e: KeyboardEvent) => {
			if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
			const mod = e.metaKey || e.ctrlKey;
			if (mod && e.key === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
			else if (mod && e.key === 'z' && e.shiftKey) { e.preventDefault(); redo(); }
			else if (mod && e.key === 'Z') { e.preventDefault(); redo(); }
			else if (e.key === 'b' && !mod) setTool('pencil');
			else if (e.key === 'e' && !mod) setTool('eraser');
			else if (e.key === 'i' && !mod) setTool('eyedropper');
		};
		document.addEventListener('keydown', handler);
		return () => document.removeEventListener('keydown', handler);
	}, [undo, redo]);

	// Force re-render when undo/redo stacks change (for button disabled state)
	useEffect(() => { forceRender(n => n + 1); }, [undoStack, redoStack]);

	const toolBtn = (t: Tool, label: string, key: string) => (
		<button onClick={() => setTool(t)} style={{
			...btn, background: tool === t ? '#6b3030' : '#3a2020',
			color: tool === t ? '#e8dcc8' : '#8a7e6b',
		}}>
			{label} <span style={{ fontSize: 9, opacity: 0.6 }}>({key})</span>
		</button>
	);

	return (
		<div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, padding: 12 }}>
			<div style={{ fontSize: 13, fontWeight: 700, color: '#d4a843' }}>Sprite Editor</div>

			{/* Toolbar */}
			<div style={{ display: 'flex', gap: 4, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'center' }}>
				{toolBtn('pencil', 'Pencil', 'b')}
				{toolBtn('eraser', 'Eraser', 'e')}
				{toolBtn('eyedropper', 'Pick', 'i')}
				<span style={{ color: '#4a3e30', margin: '0 4px' }}>|</span>
				<div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
					<div style={{
						width: 18, height: 18, borderRadius: 2,
						border: '2px solid #5a3838',
						background: selectedColor === 0
							? 'repeating-conic-gradient(#888 0% 25%, #ccc 0% 50%) 50% / 6px 6px'
							: `rgb(${palette[selectedColor][0]},${palette[selectedColor][1]},${palette[selectedColor][2]})`,
					}} />
					<span style={{ fontSize: 10, color: '#6b5a48' }}>#{selectedColor}</span>
				</div>
				<span style={{ color: '#4a3e30', margin: '0 4px' }}>|</span>
				<button onClick={undo} disabled={undoStack.length === 0}
					style={{ ...btn, opacity: undoStack.length === 0 ? 0.3 : 1 }}>Undo</button>
				<button onClick={redo} disabled={redoStack.length === 0}
					style={{ ...btn, opacity: redoStack.length === 0 ? 0.3 : 1 }}>Redo</button>
				<span style={{ color: '#4a3e30', margin: '0 4px' }}>|</span>
				<button onClick={() => onClose(new Uint8Array(pixelData.current))}
					style={{ ...btn, background: '#2a4a2a', borderColor: '#3a6a3a', color: '#a8d8a8' }}>Apply</button>
				<button onClick={() => onClose(null)}
					style={{ ...btn, color: '#a88080' }}>Cancel</button>
			</div>

			{/* Canvas */}
			<canvas
				ref={canvasRef}
				onMouseDown={onMouseDown}
				onMouseMove={onMouseMove}
				onMouseUp={onMouseUp}
				onMouseLeave={onMouseLeave}
				style={{
					imageRendering: 'pixelated', borderRadius: 4,
					border: '2px solid #5a3838',
					background: 'repeating-conic-gradient(#1a1410 0% 25%, #201810 0% 50%) 50% / 16px 16px',
					width: width * scale, height: height * scale,
					cursor: tool === 'eyedropper' ? 'crosshair' : 'cell',
				}}
			/>

			<div style={{ fontSize: 10, color: '#6b5a48' }}>{width}x{height} @ {scale}x</div>

			{/* Palette strip */}
			<div style={{ maxWidth: width * scale + 40, width: '100%' }}>
				<div style={{ fontSize: 10, color: '#6b5a48', marginBottom: 4 }}>Palette</div>
				<div style={{
					display: 'flex', flexWrap: 'wrap', gap: 1,
					background: '#1a1210', borderRadius: 4, padding: 4,
					border: '1px solid #3a2828',
				}}>
					{palette.map(([r, g, b, a], idx) => {
						const isTransparent = idx === 0;
						const isRemap = idx >= 80 && idx <= 95;
						const isSelected = idx === selectedColor;
						// Visual gaps
						const gapAfter = idx === 4 || idx === 79 || idx === 95;

						return (
							<div key={idx} style={{ marginRight: gapAfter ? 6 : 0 }}>
								<div
									onClick={() => { setSelectedColor(idx); setTool('pencil'); }}
									title={`#${idx}${isRemap ? ' (player remap)' : ''}${isTransparent ? ' (transparent)' : ''}`}
									style={{
										width: 12, height: 12, borderRadius: 1, cursor: 'pointer',
										background: isTransparent
											? 'repeating-conic-gradient(#888 0% 25%, #ccc 0% 50%) 50% / 4px 4px'
											: (a === 0 ? 'repeating-conic-gradient(#888 0% 25%, #ccc 0% 50%) 50% / 4px 4px' : `rgb(${r},${g},${b})`),
										border: isSelected
											? '2px solid #ffffff'
											: isRemap
												? '1px solid #d4a843'
												: '1px solid #2a1818',
										boxSizing: 'border-box',
									}}
								/>
							</div>
						);
					})}
				</div>
			</div>
		</div>
	);
}

const btn = {
	background: '#3a2020', border: '1px solid #5a3838', borderRadius: 3,
	color: '#e8dcc8', fontSize: 11, padding: '3px 8px', cursor: 'pointer',
} as const;
