import { describe, it, expect } from 'vitest';
import { quantizeToPalette, indexedToRGBA } from '../quantizer';
import type { RGBAColor } from '../../palette/types';

function makePalette(): RGBAColor[] {
	const pal: RGBAColor[] = new Array(256).fill(null).map(() => [0, 0, 0, 255] as RGBAColor);
	pal[0] = [0, 0, 0, 0]; // transparent
	pal[4] = [0, 0, 0, 140]; // shadow
	pal[1] = [255, 0, 0, 255]; // red
	pal[2] = [0, 255, 0, 255]; // green
	pal[3] = [0, 0, 255, 255]; // blue (but index 3 is usable unless excluded)
	pal[5] = [255, 255, 0, 255]; // yellow
	pal[6] = [128, 128, 128, 255]; // gray
	// Player color remap indices 80-95 shouldn't be used
	for (let i = 80; i <= 95; i++) {
		pal[i] = [200, 0, 0, 255]; // red-ish remap
	}
	return pal;
}

describe('Palette Quantizer', () => {
	const palette = makePalette();

	it('maps transparent pixels to index 0', () => {
		const rgba = new Uint8ClampedArray([255, 0, 0, 0]); // red but transparent
		const result = quantizeToPalette(rgba, 1, 1, palette);
		expect(result[0]).toBe(0);
	});

	it('maps solid red to nearest red palette entry', () => {
		const rgba = new Uint8ClampedArray([255, 0, 0, 255]);
		const result = quantizeToPalette(rgba, 1, 1, palette);
		expect(result[0]).toBe(1); // index 1 = pure red
	});

	it('maps solid green to nearest green palette entry', () => {
		const rgba = new Uint8ClampedArray([0, 255, 0, 255]);
		const result = quantizeToPalette(rgba, 1, 1, palette);
		expect(result[0]).toBe(2); // index 2 = pure green
	});

	it('never uses remap range indices (80-95)', () => {
		// Input a color close to the remap range red (200, 0, 0)
		const rgba = new Uint8ClampedArray([200, 0, 0, 255]);
		const result = quantizeToPalette(rgba, 1, 1, palette);
		// Should NOT map to 80-95, even though those are closer
		const idx = result[0];
		expect(idx < 80 || idx > 95).toBe(true);
	});

	it('never uses skip indices (0, 4)', () => {
		// Solid black should not map to 0 (transparent) or 4 (shadow)
		const rgba = new Uint8ClampedArray([0, 0, 0, 255]);
		const result = quantizeToPalette(rgba, 1, 1, palette);
		expect(result[0]).not.toBe(0);
		expect(result[0]).not.toBe(4);
	});

	it('handles multiple pixels', () => {
		const rgba = new Uint8ClampedArray([
			255, 0, 0, 255,   // red
			0, 255, 0, 255,   // green
			0, 0, 0, 0,       // transparent
			255, 255, 0, 255, // yellow
		]);
		const result = quantizeToPalette(rgba, 2, 2, palette);
		expect(result[0]).toBe(1); // red
		expect(result[1]).toBe(2); // green
		expect(result[2]).toBe(0); // transparent
		expect(result[3]).toBe(5); // yellow
	});

	it('indexedToRGBA round-trips with quantize', () => {
		const rgba = new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 255]);
		const indices = quantizeToPalette(rgba, 2, 1, palette);
		const result = indexedToRGBA(indices, palette);
		expect(result[0]).toBe(255); // R
		expect(result[1]).toBe(0);   // G
		expect(result[2]).toBe(0);   // B
		expect(result[3]).toBe(255); // A
		expect(result[4]).toBe(0);   // R
		expect(result[5]).toBe(255); // G
	});
});
