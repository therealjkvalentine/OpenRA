/**
 * ShpTD (Tiberian Dawn / Red Alert) sprite reader.
 * Ported from OpenRA.Mods.Cnc/SpriteLoaders/ShpTDLoader.cs
 *
 * Format: Binary file with LCW-compressed indexed-color frames.
 * Header: imageCount(u16) + padding(4) + width(u16) + height(u16) + padding(4)
 * Then imageCount frame headers, each 8 bytes.
 * Then compressed pixel data.
 */

export interface ShpFrame {
	width: number;
	height: number;
	/** Indexed pixel data (palette indices, 1 byte per pixel) */
	data: Uint8Array;
}

export interface ShpFile {
	width: number;
	height: number;
	frames: ShpFrame[];
}

// --- FastByteReader ---
class ByteReader {
	private offset: number;
	constructor(private src: Uint8Array, offset = 0) { this.offset = offset; }
	readByte(): number { return this.src[this.offset++]; }
	readWord(): number { const lo = this.readByte(); return lo | (this.readByte() << 8); }
	readUint16(): number { return this.readWord(); }
	readUint32(): number { return this.readWord() | (this.readWord() << 16); }
	copyTo(dest: Uint8Array, destOffset: number, count: number) {
		dest.set(this.src.subarray(this.offset, this.offset + count), destOffset);
		this.offset += count;
	}
	get position(): number { return this.offset; }
	set position(v: number) { this.offset = v; }
}

// --- LCW Decompression (Format80) ---
function lcwDecode(src: Uint8Array, dest: Uint8Array, srcOffset: number): number {
	const ctx = new ByteReader(src, srcOffset);
	let di = 0;

	while (true) {
		const i = ctx.readByte();
		if ((i & 0x80) === 0) {
			// case 2: copy from earlier in dest
			const secondByte = ctx.readByte();
			const count = ((i & 0x70) >> 4) + 3;
			const rpos = ((i & 0xf) << 8) + secondByte;
			if (di + count > dest.length) return di;
			const srcIdx = di - rpos;
			for (let j = 0; j < count; j++) {
				dest[di + j] = srcIdx + j === di - 1 ? dest[di - 1] : dest[srcIdx + j];
			}
			di += count;
		} else if ((i & 0x40) === 0) {
			// case 1: literal copy
			const count = i & 0x3F;
			if (count === 0) return di; // end marker
			ctx.copyTo(dest, di, count);
			di += count;
		} else {
			const count3 = i & 0x3F;
			if (count3 === 0x3E) {
				// case 4: RLE fill
				const count = ctx.readWord();
				const color = ctx.readByte();
				for (let end = di + count; di < end; di++) dest[di] = color;
			} else {
				// case 3 or 5: copy from absolute position
				const count = count3 === 0x3F ? ctx.readWord() : count3 + 3;
				let srcIdx = ctx.readWord(); // absolute position in dest
				for (let end = di + count; di < end; di++) dest[di] = dest[srcIdx++];
			}
		}
	}
}

// --- XOR Delta Decompression (Format40) ---
function xorDeltaDecode(src: Uint8Array, dest: Uint8Array, srcOffset: number): number {
	const ctx = new ByteReader(src, srcOffset);
	let di = 0;

	while (true) {
		const i = ctx.readByte();
		if ((i & 0x80) === 0) {
			const count = i & 0x7F;
			if (count === 0) {
				// case 6: RLE XOR
				const cnt = ctx.readByte();
				const value = ctx.readByte();
				for (let end = di + cnt; di < end; di++) dest[di] ^= value;
			} else {
				// case 5: XOR with literal bytes
				for (let end = di + count; di < end; di++) dest[di] ^= ctx.readByte();
			}
		} else {
			const count = i & 0x7F;
			if (count === 0) {
				const word = ctx.readWord();
				if (word === 0) return di; // end marker
				if ((word & 0x8000) === 0) {
					di += word & 0x7FFF; // case 2: skip
				} else if ((word & 0x4000) === 0) {
					// case 3: XOR with literal bytes
					for (let end = di + (word & 0x3FFF); di < end; di++) dest[di] ^= ctx.readByte();
				} else {
					// case 4: RLE XOR
					const value = ctx.readByte();
					for (let end = di + (word & 0x3FFF); di < end; di++) dest[di] ^= value;
				}
			} else {
				di += count; // case 1: skip
			}
		}
	}
}

const enum Format { XORPrev = 0x20, XORLCW = 0x40, LCW = 0x80 }

interface FrameHeader {
	fileOffset: number;
	format: number;
	refOffset: number;
	refFormat: number;
}

/**
 * Parse a ShpTD file from a binary buffer.
 * Returns decoded frames with indexed pixel data.
 */
export function parseShpTD(buffer: ArrayBuffer): ShpFile {
	const bytes = new Uint8Array(buffer);
	const r = new ByteReader(bytes);

	const imageCount = r.readUint16();
	r.position += 4; // skip unknown
	const width = r.readUint16();
	const height = r.readUint16();
	r.position += 4; // skip unknown

	const headers: FrameHeader[] = [];
	for (let i = 0; i < imageCount; i++) {
		const data = r.readUint32();
		const fileOffset = data & 0xFFFFFF;
		const format = (data >> 24) & 0xFF;
		const refOffset = r.readUint16();
		const refFormat = r.readUint16();
		headers.push({ fileOffset, format, refOffset, refFormat });
	}

	// Skip eof header + zero header (16 bytes total)
	r.position += 16;

	const dataStart = r.position;
	const frameSize = width * height;
	const decoded: (Uint8Array | null)[] = new Array(imageCount).fill(null);

	// Build reference chain
	const offsetToIndex = new Map<number, number>();
	for (let i = 0; i < imageCount; i++) {
		offsetToIndex.set(headers[i].fileOffset, i);
	}

	function decompress(idx: number): Uint8Array {
		if (decoded[idx]) return decoded[idx]!;
		const h = headers[idx];

		if (frameSize === 0) {
			decoded[idx] = new Uint8Array(0);
			return decoded[idx]!;
		}

		switch (h.format) {
			case Format.LCW: {
				const dest = new Uint8Array(frameSize);
				lcwDecode(bytes, dest, h.fileOffset);
				decoded[idx] = dest;
				break;
			}
			case Format.XORPrev: {
				const ref = decompress(idx - 1);
				const dest = new Uint8Array(ref);
				xorDeltaDecode(bytes, dest, h.fileOffset);
				decoded[idx] = dest;
				break;
			}
			case Format.XORLCW: {
				const refIdx = offsetToIndex.get(h.refOffset);
				if (refIdx === undefined) throw new Error(`Bad ref offset ${h.refOffset}`);
				const ref = decompress(refIdx);
				const dest = new Uint8Array(ref);
				xorDeltaDecode(bytes, dest, h.fileOffset);
				decoded[idx] = dest;
				break;
			}
			default:
				throw new Error(`Unknown SHP format: ${h.format}`);
		}

		return decoded[idx]!;
	}

	const frames: ShpFrame[] = [];
	for (let i = 0; i < imageCount; i++) {
		const data = decompress(i);
		frames.push({ width, height, data });
	}

	return { width, height, frames };
}
