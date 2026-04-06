import type { RGBAColor } from './types';

/**
 * Player color remap algorithm.
 * Exact port of OpenRA.Game/Graphics/PlayerColorRemap.cs
 *
 * The engine works in linear color space with HSV brightness preservation:
 * 1. Convert original palette color from sRGB to linear RGB
 * 2. Extract brightness (V = max of R,G,B in linear space)
 * 3. Construct new color using player's H,S and original's V
 * 4. Convert back to sRGB
 */

// sRGB <-> Linear conversions (from OpenRA.Game/Primitives/Color.cs)
function srgbToLinear(c: number): number {
	return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function linearToSrgb(c: number): number {
	return c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1.0 / 2.4) - 0.055;
}

// HSV to RGB (from OpenRA.Game/Primitives/Color.cs)
function hsvToRgb(h: number, s: number, v: number): [number, number, number] {
	const px = Math.abs(h * 6 - 3);
	const py = Math.abs(((h + 2 / 3) % 1) * 6 - 3);
	const pz = Math.abs(((h + 1 / 3) % 1) * 6 - 3);

	const r = v * lerp(1, clamp(px - 1, 0, 1), s);
	const g = v * lerp(1, clamp(py - 1, 0, 1), s);
	const b = v * lerp(1, clamp(pz - 1, 0, 1), s);

	return [r, g, b];
}

// RGB to HSV (from OpenRA.Game/Primitives/Color.cs)
function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
	const rgbMax = Math.max(r, Math.max(g, b));
	const rgbMin = Math.min(r, Math.min(g, b));
	const delta = rgbMax - rgbMin;
	const v = rgbMax;

	if (delta === 0) return [0, 0, v];

	let hue: number;
	if (r === rgbMax) hue = (g - b) / (6 * delta);
	else if (g === rgbMax) hue = (b - r) / (6 * delta) + 1 / 3;
	else hue = (r - g) / (6 * delta) + 2 / 3;

	let h = hue - Math.floor(hue);
	if (h < 0) h++;

	const s = delta / rgbMax;
	return [h, s, v];
}

function clamp(v: number, min: number, max: number): number {
	return Math.max(min, Math.min(max, v));
}

function lerp(a: number, b: number, t: number): number {
	return a + (b - a) * t;
}

/**
 * Apply player color remap to a palette, modifying indices 80-95.
 * Uses the exact same HSV-in-linear-space algorithm as the engine.
 *
 * @param palette - Base palette (256 RGBA colors)
 * @param playerHex - Player color as hex string e.g. "391D1D"
 * @param remapStart - First palette index to remap (default 80)
 * @param remapEnd - Last palette index to remap (default 95)
 */
export function applyPlayerColorRemap(
	palette: RGBAColor[],
	playerHex: string,
	remapStart = 80,
	remapEnd = 95,
): RGBAColor[] {
	const result = [...palette];

	// Parse player color and convert to HSV
	const hex = playerHex.replace('#', '');
	const pr = parseInt(hex.slice(0, 2), 16) / 255;
	const pg = parseInt(hex.slice(2, 4), 16) / 255;
	const pb = parseInt(hex.slice(4, 6), 16) / 255;
	const [playerH, playerS, playerV] = rgbToHsv(pr, pg, pb);

	for (let i = remapStart; i <= remapEnd; i++) {
		const [origR, origG, origB, origA] = palette[i];
		if (origA === 0) continue;

		// Convert original to linear (undo sRGB gamma and pre-multiplied alpha)
		const a = origA / 255;
		const lr = srgbToLinear(origR / 255 / a);
		const lg = srgbToLinear(origG / 255 / a);
		const lb = srgbToLinear(origB / 255 / a);

		// Extract brightness from original color in linear space
		const value = Math.max(lr, Math.max(lg, lb));

		// Construct new color with player's hue/saturation and original's brightness
		const [nr, ng, nb] = hsvToRgb(playerH, playerS, value * playerV);

		// Convert back to sRGB with pre-multiplied alpha
		result[i] = [
			Math.round(linearToSrgb(nr) * origA),
			Math.round(linearToSrgb(ng) * origA),
			Math.round(linearToSrgb(nb) * origA),
			origA,
		];
	}

	return result;
}

/** RA preset player colors */
export const RA_PRESET_COLORS = [
	'391D1D', '98331F', 'F57606', 'F50606',
	'DDB8FF', 'ACF218', '06F739', 'F2BC18',
	'200738', '280DF6', '79F2AA', '34BA93',
	'F861A4', 'C718F2', '79CEF2', '2F86F2',
];

/** Use empty string to indicate "no remap" (show original palette colors) */
export const RA_DEFAULT_COLOR = '';
