import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import { parsePalFile, paletteToUint32 } from '../reader';

const REPO_ROOT = join(import.meta.dirname, '..', '..', '..', '..', '..');

describe('Palette Reader', () => {
	it('rejects too-small buffer', () => {
		expect(() => parsePalFile(new ArrayBuffer(100))).toThrow('too small');
	});

	it('parses all-zeros as transparent index 0', () => {
		const buf = new ArrayBuffer(768);
		const colors = parsePalFile(buf);
		expect(colors).toHaveLength(256);
		// Index 0 is transparent
		expect(colors[0]).toEqual([0, 0, 0, 0]);
		// Index 4 is shadow
		expect(colors[4]).toEqual([0, 0, 0, 140]);
		// Other indices have alpha 255
		expect(colors[1][3]).toBe(255);
		expect(colors[5][3]).toBe(255);
	});

	it('correctly expands 6-bit to 8-bit', () => {
		const buf = new ArrayBuffer(768);
		const bytes = new Uint8Array(buf);
		// Set index 1 to (63, 0, 0) - max red in 6-bit
		bytes[3] = 63; // r
		bytes[4] = 0;  // g
		bytes[5] = 0;  // b
		const colors = parsePalFile(buf);
		// 63 << 2 = 252, 252 | (252 >> 6) = 252 | 3 = 255
		expect(colors[1][0]).toBe(255);
		expect(colors[1][1]).toBe(0);
		expect(colors[1][2]).toBe(0);
	});

	it('correctly expands mid-range 6-bit value', () => {
		const buf = new ArrayBuffer(768);
		const bytes = new Uint8Array(buf);
		// Set index 2 to (32, 16, 8)
		bytes[6] = 32;
		bytes[7] = 16;
		bytes[8] = 8;
		const colors = parsePalFile(buf);
		// 32 << 2 = 128, 128 | (128 >> 6) = 128 | 2 = 130
		expect(colors[2][0]).toBe(130);
		// 16 << 2 = 64, 64 | (64 >> 6) = 64 | 1 = 65
		expect(colors[2][1]).toBe(65);
		// 8 << 2 = 32, 32 | (32 >> 6) = 32 | 0 = 32
		expect(colors[2][2]).toBe(32);
	});

	it('converts to Uint32 with correct byte order', () => {
		const buf = new ArrayBuffer(768);
		const bytes = new Uint8Array(buf);
		bytes[3] = 63; // index 1: max red
		const colors = parsePalFile(buf);
		const u32 = paletteToUint32(colors);
		// Index 0 should be fully transparent (0x00000000)
		expect(u32[0]).toBe(0x00000000);
		// Index 1 should be opaque red: ABGR = 0xFF0000FF
		expect(u32[1]).toBe(0xFF0000FF);
	});

	it('parses real temperat.pal from RA maps', () => {
		const palPath = join(REPO_ROOT, 'mods/ra/maps/chernobyl/temperat.pal');
		let buf: ArrayBuffer;
		try {
			buf = readFileSync(palPath).buffer;
		} catch {
			// Skip if palette file not available (content not installed)
			console.warn('Skipping real palette test - file not found');
			return;
		}

		const colors = parsePalFile(buf);
		expect(colors).toHaveLength(256);
		// Index 0 should be transparent
		expect(colors[0][3]).toBe(0);
		// All other non-special indices should have alpha 255
		for (let i = 1; i < 256; i++) {
			if (i === 4) continue; // shadow
			expect(colors[i][3]).toBe(255);
		}
	});
});
