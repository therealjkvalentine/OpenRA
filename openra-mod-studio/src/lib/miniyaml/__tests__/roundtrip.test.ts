import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import { parseMiniYaml } from '../parser';
import { serializeMiniYaml } from '../serializer';

// Navigate from openra-mod-studio/src/lib/miniyaml/__tests__/ -> repo root
const REPO_ROOT = join(import.meta.dirname, '..', '..', '..', '..', '..');

function roundtrip(relativePath: string) {
	const filePath = join(REPO_ROOT, relativePath);
	const original = readFileSync(filePath, 'utf-8');
	const nodes = parseMiniYaml(original, relativePath);
	const reserialized = serializeMiniYaml(nodes);
	return { original, reserialized, nodes };
}

describe('MiniYaml Roundtrip', () => {
	it('roundtrips mods/ra/sequences/vehicles.yaml', () => {
		const { original, reserialized } = roundtrip('mods/ra/sequences/vehicles.yaml');
		// Compare line-by-line for easier debugging
		const origLines = original.split('\n');
		const reserLines = reserialized.split('\n');
		for (let i = 0; i < Math.min(origLines.length, reserLines.length); i++) {
			if (origLines[i] !== reserLines[i]) {
				expect.fail(
					`Line ${i + 1} differs:\n  original:     ${JSON.stringify(origLines[i])}\n  reserialized: ${JSON.stringify(reserLines[i])}`
				);
			}
		}
		expect(reserLines.length).toBe(origLines.length);
	});

	it('roundtrips mods/ra/rules/vehicles.yaml', () => {
		const { original, reserialized } = roundtrip('mods/ra/rules/vehicles.yaml');
		const origLines = original.split('\n');
		const reserLines = reserialized.split('\n');
		for (let i = 0; i < Math.min(origLines.length, reserLines.length); i++) {
			if (origLines[i] !== reserLines[i]) {
				expect.fail(
					`Line ${i + 1} differs:\n  original:     ${JSON.stringify(origLines[i])}\n  reserialized: ${JSON.stringify(reserLines[i])}`
				);
			}
		}
		expect(reserLines.length).toBe(origLines.length);
	});

	it('parses vehicles.yaml sequences with correct structure', () => {
		const { nodes } = roundtrip('mods/ra/sequences/vehicles.yaml');
		expect(nodes.length).toBeGreaterThan(0);
		// Find 1tnk image
		const tnk = nodes.find(n => n.key === '1tnk');
		expect(tnk).toBeDefined();
		// Should have children (sequences like idle, turret, icon)
		expect(tnk!.children.length).toBeGreaterThan(0);
	});
});
