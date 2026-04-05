import { useState, useRef, useCallback, useEffect } from 'react';
import { useModStore } from '../../stores/modStore';
import { detectProvider, generateIcon } from '../../lib/ai/provider';
import { quantizeToPalette, indexedToRGBA } from '../../lib/ai/quantizer';
import { parsePalFile } from '../../lib/palette/reader';
import type { AIProvider } from '../../lib/ai/provider';
import type { RGBAColor } from '../../lib/palette/types';

const ICON_SIZE = 64;

const styles = {
	container: {
		padding: 16,
		borderTop: '1px solid #313244',
	},
	title: {
		fontSize: 13,
		fontWeight: 700,
		color: '#cba6f7',
		marginBottom: 12,
	},
	section: { marginBottom: 12 },
	label: {
		fontSize: 11,
		color: '#7f849c',
		marginBottom: 4,
		display: 'block',
	},
	input: {
		width: '100%',
		padding: '6px 8px',
		background: '#313244',
		border: '1px solid #45475a',
		borderRadius: 4,
		color: '#cdd6f4',
		fontSize: 12,
		outline: 'none',
	},
	textarea: {
		width: '100%',
		padding: '6px 8px',
		background: '#313244',
		border: '1px solid #45475a',
		borderRadius: 4,
		color: '#cdd6f4',
		fontSize: 12,
		outline: 'none',
		resize: 'vertical' as const,
		minHeight: 60,
		fontFamily: 'inherit',
	},
	providerBadge: {
		display: 'inline-block',
		padding: '2px 8px',
		borderRadius: 4,
		fontSize: 10,
		marginTop: 4,
	},
	button: {
		padding: '8px 16px',
		borderRadius: 4,
		border: 'none',
		fontSize: 12,
		fontWeight: 600,
		cursor: 'pointer',
	},
	generateBtn: {
		background: '#cba6f7',
		color: '#1e1e2e',
	},
	disabledBtn: {
		background: '#45475a',
		color: '#6c7086',
		cursor: 'not-allowed',
	},
	previewRow: {
		display: 'flex',
		gap: 16,
		marginTop: 12,
		justifyContent: 'center',
	},
	previewBox: {
		textAlign: 'center' as const,
	},
	previewLabel: {
		fontSize: 10,
		color: '#6c7086',
		marginTop: 4,
	},
	canvas: {
		border: '1px solid #45475a',
		borderRadius: 4,
		imageRendering: 'pixelated' as const,
		background: 'repeating-conic-gradient(#1e1e2e 0% 25%, #181825 0% 50%) 50% / 16px 16px',
	},
	error: {
		color: '#f38ba8',
		fontSize: 11,
		marginTop: 8,
	},
	status: {
		color: '#a6adc8',
		fontSize: 11,
		marginTop: 8,
	},
};

export function IconGenerator() {
	const { selectedActor } = useModStore();
	const [apiKey, setApiKey] = useState(() => localStorage.getItem('openra-mod-studio-api-key') ?? '');
	const [provider, setProvider] = useState<AIProvider | null>(null);
	const [prompt, setPrompt] = useState('');
	const [generating, setGenerating] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [originalDataUrl, setOriginalDataUrl] = useState<string | null>(null);
	const [palette, setPalette] = useState<RGBAColor[] | null>(null);

	const originalCanvasRef = useRef<HTMLCanvasElement>(null);
	const quantizedCanvasRef = useRef<HTMLCanvasElement>(null);

	// Auto-detect provider when key changes
	useEffect(() => {
		if (apiKey.trim().length > 10) {
			const detected = detectProvider(apiKey);
			setProvider(detected);
			localStorage.setItem('openra-mod-studio-api-key', apiKey);
		} else {
			setProvider(null);
		}
	}, [apiKey]);

	// Load palette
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
			.then(buf => {
				if (buf) setPalette(parsePalFile(buf));
			})
			.catch(() => {
				// Use a fallback greyscale palette
				const fallback: RGBAColor[] = [];
				for (let i = 0; i < 256; i++) {
					fallback.push([i, i, i, i === 0 ? 0 : 255]);
				}
				setPalette(fallback);
			});
	}, []);

	// Auto-fill prompt from selected actor
	useEffect(() => {
		if (selectedActor && !prompt) {
			setPrompt(`${selectedActor.displayName} - military unit icon, top-down view, pixel art`);
		}
	}, [selectedActor]);

	const handleGenerate = useCallback(async () => {
		if (!provider || !apiKey || !prompt) return;
		setGenerating(true);
		setError(null);

		try {
			const dataUrl = await generateIcon(apiKey, provider, prompt, ICON_SIZE);
			setOriginalDataUrl(dataUrl);

			// Draw original to canvas
			const img = new Image();
			img.onload = () => {
				const origCanvas = originalCanvasRef.current;
				if (origCanvas) {
					origCanvas.width = ICON_SIZE;
					origCanvas.height = ICON_SIZE;
					const ctx = origCanvas.getContext('2d')!;
					ctx.clearRect(0, 0, ICON_SIZE, ICON_SIZE);
					ctx.drawImage(img, 0, 0, ICON_SIZE, ICON_SIZE);

					// Quantize if palette available
					if (palette) {
						const imageData = ctx.getImageData(0, 0, ICON_SIZE, ICON_SIZE);
						const indices = quantizeToPalette(imageData.data, ICON_SIZE, ICON_SIZE, palette);
						const quantizedRGBA = indexedToRGBA(indices, palette);

						const qCanvas = quantizedCanvasRef.current;
						if (qCanvas) {
							qCanvas.width = ICON_SIZE;
							qCanvas.height = ICON_SIZE;
							const qCtx = qCanvas.getContext('2d')!;
							const qImageData = qCtx.createImageData(ICON_SIZE, ICON_SIZE);
							qImageData.data.set(quantizedRGBA);
							qCtx.putImageData(qImageData, 0, 0);
						}
					}
				}
			};
			img.src = dataUrl;
		} catch (err) {
			setError(String(err instanceof Error ? err.message : err));
		} finally {
			setGenerating(false);
		}
	}, [apiKey, provider, prompt, palette]);

	if (!selectedActor) return null;

	return (
		<div style={styles.container}>
			<div style={styles.title}>AI Icon Generator</div>

			<div style={styles.section}>
				<label style={styles.label}>API Key (auto-detects provider)</label>
				<input
					style={styles.input}
					type="password"
					placeholder="sk-ant-... or sk-proj-..."
					value={apiKey}
					onChange={e => setApiKey(e.target.value)}
				/>
				{provider && (
					<span style={{
						...styles.providerBadge,
						background: provider.name === 'unknown' ? '#45475a' : '#313244',
						color: provider.name === 'unknown' ? '#f38ba8' : '#a6e3a1',
					}}>
						{provider.displayName}
					</span>
				)}
			</div>

			<div style={styles.section}>
				<label style={styles.label}>Prompt</label>
				<textarea
					style={styles.textarea}
					value={prompt}
					onChange={e => setPrompt(e.target.value)}
					placeholder="Describe the unit icon..."
				/>
			</div>

			<button
				style={{
					...styles.button,
					...(generating || !provider || provider.name === 'unknown' ? styles.disabledBtn : styles.generateBtn),
				}}
				onClick={handleGenerate}
				disabled={generating || !provider || provider.name === 'unknown'}
			>
				{generating ? 'Generating...' : 'Generate Icon'}
			</button>

			{error && <div style={styles.error}>{error}</div>}

			{originalDataUrl && (
				<div style={styles.previewRow}>
					<div style={styles.previewBox}>
						<canvas
							ref={originalCanvasRef}
							width={ICON_SIZE}
							height={ICON_SIZE}
							style={{ ...styles.canvas, width: ICON_SIZE * 2, height: ICON_SIZE * 2 }}
						/>
						<div style={styles.previewLabel}>AI Original</div>
					</div>
					<div style={styles.previewBox}>
						<canvas
							ref={quantizedCanvasRef}
							width={ICON_SIZE}
							height={ICON_SIZE}
							style={{ ...styles.canvas, width: ICON_SIZE * 2, height: ICON_SIZE * 2 }}
						/>
						<div style={styles.previewLabel}>Palette Quantized</div>
					</div>
				</div>
			)}

			{!palette && (
				<div style={styles.status}>
					Palette not loaded - quantization preview unavailable.
					Install game content to enable palette-accurate preview.
				</div>
			)}
		</div>
	);
}
