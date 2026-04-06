import type { RGBAColor } from '../palette/types';

export interface QuantizeOptions {
	/** Palette indices to skip (won't be used in output). Default: [0, 4] */
	skipIndices?: number[];
	/** Range of indices reserved for player color remap. Default: [80, 95] */
	remapRange?: [number, number];
	/** Alpha threshold below which a pixel is considered transparent. Default: 128 */
	alphaThreshold?: number;
}

/**
 * Quantize an RGBA image to a 256-color indexed palette.
 * Returns a Uint8Array of palette indices, one per pixel.
 *
 * - Transparent pixels (alpha < threshold) map to index 0
 * - Remaining pixels map to nearest palette color by Euclidean RGB distance
 * - Reserved indices (skip + remap range) are never used in output
 */
export function quantizeToPalette(
	rgbaPixels: Uint8ClampedArray | Uint8Array,
	width: number,
	height: number,
	palette: RGBAColor[],
	options: QuantizeOptions = {},
): Uint8Array {
	const {
		skipIndices = [0, 4],
		remapRange = [80, 95],
		alphaThreshold = 128,
	} = options;

	const pixelCount = width * height;
	const output = new Uint8Array(pixelCount);

	// Build set of usable palette indices
	const skipSet = new Set(skipIndices);
	const usableIndices: number[] = [];
	for (let i = 0; i < palette.length; i++) {
		if (skipSet.has(i)) continue;
		if (i >= remapRange[0] && i <= remapRange[1]) continue;
		if (palette[i][3] === 0) continue; // skip transparent palette entries
		usableIndices.push(i);
	}

	// Pre-extract RGB from usable palette entries for fast lookup
	const usableR = new Uint8Array(usableIndices.length);
	const usableG = new Uint8Array(usableIndices.length);
	const usableB = new Uint8Array(usableIndices.length);
	for (let i = 0; i < usableIndices.length; i++) {
		const c = palette[usableIndices[i]];
		usableR[i] = c[0];
		usableG[i] = c[1];
		usableB[i] = c[2];
	}

	for (let p = 0; p < pixelCount; p++) {
		const off = p * 4;
		const r = rgbaPixels[off];
		const g = rgbaPixels[off + 1];
		const b = rgbaPixels[off + 2];
		const a = rgbaPixels[off + 3];

		// Transparent pixel -> index 0
		if (a < alphaThreshold) {
			output[p] = 0;
			continue;
		}

		// Find nearest palette color
		let bestDist = Infinity;
		let bestIdx = usableIndices[0];
		for (let i = 0; i < usableIndices.length; i++) {
			const dr = r - usableR[i];
			const dg = g - usableG[i];
			const db = b - usableB[i];
			const dist = dr * dr + dg * dg + db * db;
			if (dist < bestDist) {
				bestDist = dist;
				bestIdx = usableIndices[i];
				if (dist === 0) break; // exact match
			}
		}

		output[p] = bestIdx;
	}

	return output;
}

/**
 * Render quantized indexed pixels back to RGBA using a palette.
 * Returns a Uint8ClampedArray suitable for ImageData.
 */
export function indexedToRGBA(
	indices: Uint8Array,
	palette: RGBAColor[],
): Uint8ClampedArray {
	const rgba = new Uint8ClampedArray(indices.length * 4);
	for (let i = 0; i < indices.length; i++) {
		const color = palette[indices[i]];
		const off = i * 4;
		rgba[off] = color[0];
		rgba[off + 1] = color[1];
		rgba[off + 2] = color[2];
		rgba[off + 3] = color[3];
	}
	return rgba;
}
