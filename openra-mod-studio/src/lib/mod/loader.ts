import { parseMiniYaml, findNode, getNodeValue } from '../miniyaml';
import type { MiniYamlNode } from '../miniyaml';
import type { ModManifest, ActorDefinition, SequenceImage, SequenceEntry } from './types';

/**
 * Parse mod.yaml manifest to extract metadata and file lists.
 */
export function parseManifest(yaml: string, modId: string): ModManifest {
	const nodes = parseMiniYaml(yaml, 'mod.yaml');

	const metadata = findNode(nodes, 'Metadata');
	const rawTitle = metadata ? getNodeValue(metadata.children, 'Title') ?? modId : modId;
	// Resolve fluent reference keys to human-readable names
	const KNOWN_TITLES: Record<string, string> = {
		'mod-title': { ra: 'Red Alert', cnc: 'Tiberian Dawn', d2k: 'Dune 2000', ts: 'Tiberian Sun' }[modId] ?? modId,
	};
	const title = KNOWN_TITLES[rawTitle] ?? rawTitle;
	const version = metadata ? getNodeValue(metadata.children, 'Version') ?? '' : '';

	const rulesFiles = extractFileList(nodes, 'Rules', modId);
	const sequenceFiles = extractFileList(nodes, 'Sequences', modId);

	return { id: modId, title, version, rulesFiles, sequenceFiles };
}

function extractFileList(nodes: MiniYamlNode[], sectionKey: string, modId: string): string[] {
	const section = findNode(nodes, sectionKey);
	if (!section) return [];

	// Files are listed as children with the path as the key, e.g.:
	//   Rules:
	//     ra|rules/vehicles.yaml
	//     ra|rules/ships.yaml
	// OR as a single value if comma-separated
	if (section.children.length > 0) {
		return section.children
			.filter(c => c.key !== null)
			.map(c => resolveModPath(c.key!, modId));
	}

	if (section.value) {
		return section.value
			.split(',')
			.map(f => f.trim())
			.filter(f => f.length > 0)
			.map(f => resolveModPath(f, modId));
	}

	return [];
}

/**
 * Resolve a mod-relative path like "ra|rules/vehicles.yaml" to "rules/vehicles.yaml".
 * The prefix before | is the mod ID (which we know already).
 */
function resolveModPath(path: string, _modId: string): string {
	const pipeIdx = path.indexOf('|');
	if (pipeIdx >= 0) {
		return path.slice(pipeIdx + 1);
	}
	return path;
}

/**
 * Parse a rules YAML file into actor definitions.
 */
export function parseRules(yaml: string, filename: string): ActorDefinition[] {
	const nodes = parseMiniYaml(yaml, filename);
	const actors: ActorDefinition[] = [];

	for (const node of nodes) {
		if (!node.key) continue; // skip blank lines

		const isTemplate = node.key.startsWith('^');
		if (isTemplate) continue; // skip template definitions for the index

		const actor = extractActorDefinition(node);
		actors.push(actor);
	}

	return actors;
}

function extractActorDefinition(node: MiniYamlNode): ActorDefinition {
	const id = node.key!;
	const children = node.children;

	// Extract inherits
	const inheritsFrom: string[] = [];
	for (const child of children) {
		if (child.key?.startsWith('Inherits') && child.value) {
			inheritsFrom.push(child.value);
		}
	}

	// Extract Buildable trait
	const buildable = findNode(children, 'Buildable');
	let queue: string | null = null;
	let buildPaletteOrder = 0;
	let prerequisites: string[] = [];

	if (buildable) {
		queue = getNodeValue(buildable.children, 'Queue');
		const orderStr = getNodeValue(buildable.children, 'BuildPaletteOrder');
		if (orderStr) buildPaletteOrder = parseInt(orderStr, 10) || 0;
		const prereqStr = getNodeValue(buildable.children, 'Prerequisites');
		if (prereqStr) {
			prerequisites = prereqStr.split(',').map(p => p.trim()).filter(p => p.length > 0);
		}
	}

	// Extract Tooltip
	const tooltip = findNode(children, 'Tooltip');
	const displayName = tooltip ? getNodeValue(tooltip.children, 'Name') : null;

	// Extract Valued
	const valued = findNode(children, 'Valued');
	const costStr = valued ? getNodeValue(valued.children, 'Cost') : null;
	const cost = costStr ? parseInt(costStr, 10) : null;

	// Collect all traits
	const traits: Record<string, MiniYamlNode> = {};
	for (const child of children) {
		if (child.key && !child.key.startsWith('Inherits') && !child.key.startsWith('-')) {
			traits[child.key] = child;
		}
	}

	return { id, displayName, cost, queue, buildPaletteOrder, prerequisites, inheritsFrom, traits, rawNode: node };
}

/**
 * Parse a sequences YAML file into sequence image definitions.
 */
export function parseSequences(yaml: string, filename: string): SequenceImage[] {
	const nodes = parseMiniYaml(yaml, filename);
	const images: SequenceImage[] = [];

	for (const node of nodes) {
		if (!node.key) continue;

		const image = extractSequenceImage(node);
		images.push(image);
	}

	return images;
}

function extractSequenceImage(node: MiniYamlNode): SequenceImage {
	const id = node.key!;
	const children = node.children;

	// Get defaults
	const defaults = findNode(children, 'Defaults');
	const defaultFilename = defaults ? getNodeValue(defaults.children, 'Filename') : null;
	const defaultFacingsStr = defaults ? getNodeValue(defaults.children, 'Facings') : null;
	const defaultFacings = defaultFacingsStr ? parseInt(defaultFacingsStr, 10) : 1;

	const sequences: SequenceEntry[] = [];
	for (const child of children) {
		if (!child.key || child.key === 'Defaults' || child.key === 'Inherits') continue;

		const seq = extractSequenceEntry(child, defaultFilename, defaultFacings);
		sequences.push(seq);
	}

	return { id, sequences, rawNode: node };
}

function extractSequenceEntry(
	node: MiniYamlNode,
	defaultFilename: string | null,
	defaultFacings: number,
): SequenceEntry {
	const name = node.key!;

	// If the value is a simple string (no children), it's a filename reference
	// e.g., "icon: mcvicon.shp" or "icon:" with children
	let filename = node.value ?? null;
	let start = 0;
	let length: number | null = null;
	let facings = defaultFacings;
	let tick = 40;

	if (node.children.length > 0) {
		filename = getNodeValue(node.children, 'Filename') ?? filename ?? defaultFilename;
		const startStr = getNodeValue(node.children, 'Start');
		if (startStr) start = parseInt(startStr, 10) || 0;
		const lengthStr = getNodeValue(node.children, 'Length');
		if (lengthStr === '*') length = -1; // sentinel for "all frames"
		else if (lengthStr) length = parseInt(lengthStr, 10) || null;
		const facingsStr = getNodeValue(node.children, 'Facings');
		if (facingsStr) facings = parseInt(facingsStr, 10) || defaultFacings;
		const tickStr = getNodeValue(node.children, 'Tick');
		if (tickStr) tick = parseInt(tickStr, 10) || 40;
	} else if (!filename) {
		filename = defaultFilename;
	}

	return { name, filename, start, length, facings, tick, rawNode: node };
}
