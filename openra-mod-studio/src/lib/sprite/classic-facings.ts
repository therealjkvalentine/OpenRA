/**
 * Classic Westwood SHP frame ordering for UseClassicFacings vehicles.
 *
 * The engine uses a NON-LINEAR lookup table (OpenRA.Mods.Cnc/Util.cs)
 * to map facing angles to sprite frame indices. Diagonal directions
 * do NOT fall at clean multiples of 4.
 *
 * OpenRA WAngle system: 0=N, increases counter-clockwise.
 * N=0, NW=128, W=256, SW=384, S=512, SE=640, E=768, NE=896.
 *
 * The original Westwood SHP direction order is counter-clockwise:
 * N, NW, W, SW, S, SE, E, NE.
 */

/**
 * The SpriteFacings angle for each of the 32 frames in a classic SHP.
 * Ported from OpenRA.Mods.Cnc/Util.cs SpriteFacings array.
 */
export const CLASSIC_SPRITE_FACINGS = [
	0, 40, 74, 112, 146, 172, 200, 228,
	256, 284, 312, 340, 370, 402, 436, 472,
	512, 552, 588, 626, 658, 684, 712, 740,
	768, 796, 824, 852, 882, 914, 948, 984,
] as const;

/**
 * The 8 compass directions and their OpenRA WAngle values.
 * Order: counter-clockwise from North (matching SHP layout).
 */
export const COMPASS_DIRECTIONS = [
	{ name: 'N', angle: 0 },
	{ name: 'NW', angle: 128 },
	{ name: 'W', angle: 256 },
	{ name: 'SW', angle: 384 },
	{ name: 'S', angle: 512 },
	{ name: 'SE', angle: 640 },
	{ name: 'E', angle: 768 },
	{ name: 'NE', angle: 896 },
] as const;

/**
 * Maps each of the 32 SHP frame indices to the nearest compass direction index
 * (into COMPASS_DIRECTIONS). Accounts for the non-linear ClassicIndexFacing lookup.
 *
 * Usage: FRAME_TO_DIRECTION[frameIndex] gives the COMPASS_DIRECTIONS index.
 */
export const FRAME_TO_DIRECTION = [
	0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 2, 3, 3, 3, 3, 4,
	4, 4, 5, 5, 5, 5, 6, 6, 6, 6, 6, 7, 7, 7, 7, 0,
] as const;

/**
 * Build a 32-frame SHP layout from 8 source images.
 *
 * @param sourceFrames - 8 source images in GENERATION ORDER:
 *   [E, SE, S, SW, W, NW, N, NE] (clockwise from East, the standard
 *   AI rotation output). Each element is whatever type represents a frame
 *   (ImageData, Uint8Array of indices, etc.)
 * @returns Array of 32 elements, each referencing the correct source frame.
 *
 * Example:
 *   const sources = [imgE, imgSE, imgS, imgSW, imgW, imgNW, imgN, imgNE];
 *   const shpFrames = buildClassicFrameOrder(sources);
 *   // shpFrames[0] === imgN, shpFrames[3] === imgNW, shpFrames[8] === imgW, etc.
 */
export function buildClassicFrameOrder<T>(sourceFrames: readonly [T, T, T, T, T, T, T, T]): T[] {
	// Source order:  0=E, 1=SE, 2=S, 3=SW, 4=W, 5=NW, 6=N, 7=NE
	// Direction order (COMPASS_DIRECTIONS): 0=N, 1=NW, 2=W, 3=SW, 4=S, 5=SE, 6=E, 7=NE
	// Map from COMPASS_DIRECTIONS index to source index:
	const dirToSource = [6, 5, 4, 3, 2, 1, 0, 7]; // N=src6, NW=src5, W=src4, ...

	return FRAME_TO_DIRECTION.map(dirIdx => sourceFrames[dirToSource[dirIdx]]);
}
