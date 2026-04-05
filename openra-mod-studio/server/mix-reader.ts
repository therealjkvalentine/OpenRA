import fs from 'fs';
import path from 'path';
import { decryptMixHeader } from './blowfish.js';

/**
 * MIX file reader for Westwood C&C / Red Alert archives.
 * Ported from OpenRA.Mods.Cnc/FileSystem/MixFile.cs and PackageEntry.cs
 *
 * MIX files store entries by hash - filenames are not stored in the archive.
 * We hash known filenames and look them up in the index.
 */

interface MixEntry {
	hash: number;
	offset: number;
	length: number;
}

interface MixIndex {
	entries: Map<number, MixEntry>;
	dataStart: number;
	buffer: Buffer;
}

// --- Classic hash (RA1/TD) ---
function hashFilenameClassic(name: string): number {
	const upper = name.toUpperCase();
	const padding = upper.length % 4 !== 0 ? 4 - (upper.length % 4) : 0;
	const paddedLength = upper.length + padding;

	const bytes = Buffer.alloc(paddedLength, 0);
	for (let i = 0; i < upper.length; i++) {
		bytes[i] = upper.charCodeAt(i) & 0x7F;
	}

	// Read as uint32 LE array and accumulate with rotate-left-1
	let result = 0;
	for (let i = 0; i < paddedLength; i += 4) {
		const next = bytes.readUInt32LE(i);
		result = (((result << 1) | (result >>> 31)) + next) >>> 0;
	}

	return result;
}

// --- CRC32 hash (TS/RA2) ---
const crc32Table: number[] = [];
(function initCRC32() {
	for (let i = 0; i < 256; i++) {
		let crc = i;
		for (let j = 0; j < 8; j++) {
			crc = (crc & 1) ? ((crc >>> 1) ^ 0xEDB88320) : (crc >>> 1);
		}
		crc32Table[i] = crc >>> 0;
	}
})();

function crc32(data: Buffer): number {
	let crc = 0xFFFFFFFF;
	for (let i = 0; i < data.length; i++) {
		crc = (crc32Table[(crc ^ data[i]) & 0xFF] ^ (crc >>> 8)) >>> 0;
	}
	return crc >>> 0;
}

function hashFilenameCRC32(name: string): number {
	const upper = name.toUpperCase();
	const length = upper.length;
	const padding = length % 4 !== 0 ? 4 - (length % 4) : 0;
	const paddedLength = length + padding;

	const bytes = Buffer.alloc(paddedLength, 0);
	for (let i = 0; i < length; i++) {
		bytes[i] = upper.charCodeAt(i) & 0x7F;
	}

	const lengthRoundedDownToFour = Math.floor(length / 4) * 4;
	if (length !== lengthRoundedDownToFour) {
		bytes[length] = length - lengthRoundedDownToFour;
		for (let p = 1; p < padding; p++) {
			bytes[length + p] = bytes[lengthRoundedDownToFour];
		}
	}

	return crc32(bytes);
}

function parseMixHeader(buf: Buffer): MixIndex {
	let offset = 0;

	// Detect format - first uint16: 0 = RA format, non-zero = C&C format
	const firstWord = buf.readUInt16LE(offset);
	const isCncMix = firstWord !== 0;

	let isEncrypted = false;
	if (!isCncMix) {
		const flags = buf.readUInt16LE(2);
		isEncrypted = (flags & 0x2) !== 0;
	}

	if (isEncrypted) {
		try {
			const { headerData, headerEnd } = decryptMixHeader(buf, 4);
			const numFiles = headerData.readUInt16LE(0);
			const _dataSize = headerData.readUInt32LE(2);
			const entries = new Map<number, MixEntry>();
			let off = 6;
			for (let i = 0; i < numFiles; i++) {
				const hash = headerData.readUInt32LE(off); off += 4;
				const entryOffset = headerData.readUInt32LE(off); off += 4;
				const length = headerData.readUInt32LE(off); off += 4;
				entries.set(hash, { hash, offset: entryOffset, length });
			}
			return { entries, dataStart: headerEnd, buffer: buf };
		} catch (e) {
			console.warn('Failed to decrypt MIX header:', e);
			return { entries: new Map(), dataStart: 0, buffer: buf };
		}
	}

	// Parse header
	const headerOffset = isCncMix ? 0 : 4;
	offset = headerOffset;
	const numFiles = buf.readUInt16LE(offset); offset += 2;
	const _dataSize = buf.readUInt32LE(offset); offset += 4;

	const entries = new Map<number, MixEntry>();
	for (let i = 0; i < numFiles; i++) {
		const hash = buf.readUInt32LE(offset); offset += 4;
		const entryOffset = buf.readUInt32LE(offset); offset += 4;
		const length = buf.readUInt32LE(offset); offset += 4;
		entries.set(hash, { hash, offset: entryOffset, length });
	}

	const dataStart = headerOffset + 6 + numFiles * 12;
	return { entries, dataStart, buffer: buf };
}

/**
 * A loaded MIX archive that can extract files by name.
 */
export class MixArchive {
	private index: MixIndex;
	private name: string;

	constructor(filePath: string) {
		this.name = path.basename(filePath);
		const buf = fs.readFileSync(filePath);
		this.index = parseMixHeader(buf);
	}

	/**
	 * Extract a file from the archive by name.
	 * Returns null if not found.
	 */
	extract(filename: string): Buffer | null {
		// Try classic hash first (RA1/TD), then CRC32 (TS/RA2)
		const classicHash = hashFilenameClassic(filename);
		const crcHash = hashFilenameCRC32(filename);

		const entry = this.index.entries.get(classicHash) ?? this.index.entries.get(crcHash);
		if (!entry) return null;

		const start = this.index.dataStart + entry.offset;
		return Buffer.from(this.index.buffer.subarray(start, start + entry.length));
	}

	/** Check if a filename exists in this archive */
	has(filename: string): boolean {
		const classicHash = hashFilenameClassic(filename);
		const crcHash = hashFilenameCRC32(filename);
		return this.index.entries.has(classicHash) || this.index.entries.has(crcHash);
	}

	get entryCount(): number { return this.index.entries.size; }
	get archiveName(): string { return this.name; }
}

/**
 * Load all MIX archives for a mod from the content directory.
 */
export function loadMixArchives(contentDir: string): MixArchive[] {
	if (!fs.existsSync(contentDir)) return [];
	const archives: MixArchive[] = [];

	// Load from content dir and all subdirectories (e.g., expand/)
	function scanDir(dir: string) {
		if (!fs.existsSync(dir)) return;
		for (const file of fs.readdirSync(dir)) {
			const fullPath = path.join(dir, file);
			if (file.endsWith('.mix')) {
				try {
					archives.push(new MixArchive(fullPath));
				} catch (e) {
					console.warn(`Failed to load ${file}:`, e);
				}
			} else if (fs.statSync(fullPath).isDirectory()) {
				scanDir(fullPath);
			}
		}
	}

	scanDir(contentDir);
	return archives;
}
