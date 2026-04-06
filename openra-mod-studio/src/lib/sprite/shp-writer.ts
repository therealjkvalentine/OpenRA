/**
 * ShpTD (Tiberian Dawn / Red Alert) sprite writer.
 * Encodes indexed-color frames into the SHP binary format
 * using literal-only LCW compression (Format80).
 *
 * Produces valid SHP files readable by OpenRA and the ShpTD loader.
 * Files are slightly larger than optimally compressed SHPs since
 * we don't use back-references or RLE, but correctness is trivial.
 */

/**
 * LCW-encode a frame using literal-only encoding.
 * Chunks data into groups of up to 63 bytes, each prefixed with 0x80|count.
 * Terminates with 0x80 (count=0 = end marker).
 */
function lcwEncodeLiteral(data: Uint8Array): Uint8Array {
	const chunks: Uint8Array[] = [];
	let offset = 0;

	while (offset < data.length) {
		const count = Math.min(63, data.length - offset);
		const chunk = new Uint8Array(1 + count);
		chunk[0] = 0x80 | count; // case 1: literal copy, high bit set + count in low 6 bits
		chunk.set(data.subarray(offset, offset + count), 1);
		chunks.push(chunk);
		offset += count;
	}

	// End marker: 0x80 with count=0
	chunks.push(new Uint8Array([0x80]));

	const totalLen = chunks.reduce((s, c) => s + c.length, 0);
	const result = new Uint8Array(totalLen);
	let pos = 0;
	for (const c of chunks) {
		result.set(c, pos);
		pos += c.length;
	}
	return result;
}

function writeU16(view: DataView, offset: number, value: number) {
	view.setUint16(offset, value, true); // little-endian
}

function writeU32(view: DataView, offset: number, value: number) {
	view.setUint32(offset, value, true);
}

/**
 * Encode frames into a ShpTD binary file.
 *
 * @param width  Frame width in pixels
 * @param height Frame height in pixels
 * @param frames Array of indexed pixel data (one Uint8Array per frame, each width*height bytes)
 * @returns ArrayBuffer containing the complete SHP file
 */
export function encodeShpTD(width: number, height: number, frames: Uint8Array[]): ArrayBuffer {
	const imageCount = frames.length;

	// Compress all frames first so we know their sizes
	const compressed = frames.map(f => lcwEncodeLiteral(f));

	// Header: 14 bytes
	// Frame index: (imageCount + 2) * 8 bytes  (includes EOF + zero headers)
	const headerSize = 14;
	const indexSize = (imageCount + 2) * 8;
	const dataStart = headerSize + indexSize;

	// Calculate frame offsets (absolute file positions)
	const offsets: number[] = [];
	let pos = dataStart;
	for (const c of compressed) {
		offsets.push(pos);
		pos += c.length;
	}

	const totalSize = pos;
	const buffer = new ArrayBuffer(totalSize);
	const view = new DataView(buffer);
	const bytes = new Uint8Array(buffer);

	// Write header
	writeU16(view, 0, imageCount);   // image count
	// 4 bytes padding (zeros) at offset 2
	writeU16(view, 6, width);
	writeU16(view, 8, height);
	// 4 bytes padding (zeros) at offset 10

	// Write frame headers
	for (let i = 0; i < imageCount; i++) {
		const hdrOff = headerSize + i * 8;
		// offset (24 bits) | format (8 bits) packed into u32
		const formatByte = 0x80; // LCW
		writeU32(view, hdrOff, (offsets[i] & 0xFFFFFF) | (formatByte << 24));
		writeU16(view, hdrOff + 4, 0); // refOffset
		writeU16(view, hdrOff + 6, 0); // refFormat
	}

	// EOF header (offset = file size, format = 0)
	const eofOff = headerSize + imageCount * 8;
	writeU32(view, eofOff, totalSize & 0xFFFFFF);
	writeU16(view, eofOff + 4, 0);
	writeU16(view, eofOff + 6, 0);

	// Zero header
	const zeroOff = eofOff + 8;
	writeU32(view, zeroOff, 0);
	writeU16(view, zeroOff + 4, 0);
	writeU16(view, zeroOff + 6, 0);

	// Write compressed frame data
	for (let i = 0; i < imageCount; i++) {
		bytes.set(compressed[i], offsets[i]);
	}

	return buffer;
}
