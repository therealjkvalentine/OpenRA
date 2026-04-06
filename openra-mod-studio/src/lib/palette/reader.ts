import type { PaletteConfig, RGBAColor } from './types';

const PALETTE_SIZE = 256;
const BYTES_PER_COLOR = 3;
const EXPECTED_FILE_SIZE = PALETTE_SIZE * BYTES_PER_COLOR; // 768

/**
 * Parse a Westwood .pal file into an array of RGBA colors.
 *
 * Format: 256 colors, 3 bytes each (R, G, B), 6-bit per channel (0-63).
 * Algorithm from OpenRA.Game/Graphics/Palette.cs lines 80-101.
 */
export function parsePalFile(
	buffer: ArrayBuffer,
	config: PaletteConfig = {},
): RGBAColor[] {
	if (buffer.byteLength < EXPECTED_FILE_SIZE) {
		throw new Error(`Palette file too small: ${buffer.byteLength} bytes (expected ${EXPECTED_FILE_SIZE})`);
	}

	const bytes = new Uint8Array(buffer);
	const { transparentIndices = [0], shadowIndices = [4] } = config;
	const transparentSet = new Set(transparentIndices);
	const shadowSet = new Set(shadowIndices);

	const colors: RGBAColor[] = new Array(PALETTE_SIZE);

	for (let i = 0; i < PALETTE_SIZE; i++) {
		if (transparentSet.has(i)) {
			colors[i] = [0, 0, 0, 0];
			continue;
		}

		if (shadowSet.has(i)) {
			colors[i] = [0, 0, 0, 140];
			continue;
		}

		const rRaw = bytes[i * BYTES_PER_COLOR];
		const gRaw = bytes[i * BYTES_PER_COLOR + 1];
		const bRaw = bytes[i * BYTES_PER_COLOR + 2];

		// Expand 6-bit (0-63) to 8-bit (0-255):
		// Shift left by 2, then replicate the top 2 bits into the bottom 2
		let r = (rRaw << 2) & 0xFF;
		let g = (gRaw << 2) & 0xFF;
		let b = (bRaw << 2) & 0xFF;
		r = (r | (r >> 6)) & 0xFF;
		g = (g | (g >> 6)) & 0xFF;
		b = (b | (b >> 6)) & 0xFF;

		colors[i] = [r, g, b, 255];
	}

	return colors;
}

/**
 * Convert palette colors to a Uint32Array suitable for fast canvas ImageData rendering.
 * Byte order: little-endian ABGR (canvas native on x86/ARM).
 */
export function paletteToUint32(colors: RGBAColor[]): Uint32Array {
	const arr = new Uint32Array(colors.length);
	for (let i = 0; i < colors.length; i++) {
		const [r, g, b, a] = colors[i];
		arr[i] = (a << 24) | (b << 16) | (g << 8) | r;
	}
	return arr;
}
