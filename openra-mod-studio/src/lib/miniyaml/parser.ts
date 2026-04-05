import type { MiniYamlNode, SourceLocation } from './types';

const SPACES_PER_LEVEL = 4;

/**
 * Parse MiniYaml text into a tree of nodes.
 * Faithfully implements the algorithm from OpenRA.Game/MiniYaml.cs lines 201-383.
 */
export function parseMiniYaml(text: string, filename = '<inline>'): MiniYamlNode[] {
	const lines = text.split('\n');
	// Remove trailing empty line from split (matches engine behavior with ReadAllLines)
	if (lines.length > 0 && lines[lines.length - 1] === '') {
		lines.pop();
	}

	interface ParsedLine {
		level: number;
		key: string | null;
		value: string | null;
		comment: string | null;
		location: SourceLocation;
	}

	const parsedLines: ParsedLine[] = [];
	const result: MiniYamlNode[][] = [[]];

	function buildCompletedSubNode(level: number) {
		const lastLevel = parsedLines[parsedLines.length - 1].level;

		// Ensure result array is large enough
		while (lastLevel >= result.length) {
			result.push([]);
		}

		while (parsedLines.length > 0 && parsedLines[parsedLines.length - 1].level >= level) {
			const parent = parsedLines[parsedLines.length - 1];
			let startOfRange = parsedLines.length - 1;
			while (startOfRange > 0 && parsedLines[startOfRange - 1].level === parent.level) {
				startOfRange--;
			}

			// Add siblings (all but the last at this level)
			for (let i = startOfRange; i < parsedLines.length - 1; i++) {
				const sibling = parsedLines[i];
				result[parent.level].push({
					key: sibling.key,
					value: sibling.value,
					comment: sibling.comment,
					children: [],
					location: sibling.location,
				});
			}

			// Add parent with children from the level below
			const childNodes = parent.level + 1 < result.length ? result[parent.level + 1] : null;
			result[parent.level].push({
				key: parent.key,
				value: parent.value,
				comment: parent.comment,
				children: childNodes ? [...childNodes] : [],
				location: parent.location,
			});
			if (childNodes) childNodes.length = 0;

			parsedLines.splice(startOfRange, parsedLines.length - startOfRange);
		}
	}

	const topLevelNodes: MiniYamlNode[] = [];

	for (let lineNo = 0; lineNo < lines.length; lineNo++) {
		const line = lines[lineNo];
		const location: SourceLocation = { filename, line: lineNo + 1 };

		let keyStart = 0;
		let level = 0;
		let spaces = 0;
		let textStart = false;

		// Count indentation
		if (line.length > 0) {
			while (keyStart < line.length && !textStart) {
				const ch = line[keyStart];
				if (ch === ' ') {
					spaces++;
					if (spaces >= SPACES_PER_LEVEL) {
						spaces = 0;
						level++;
					}
					keyStart++;
				} else if (ch === '\t') {
					level++;
					keyStart++;
				} else {
					textStart = true;
				}
			}
		}

		// Parse key, value, comment from the remaining text
		let key: string | null = null;
		let value: string | null = null;
		let comment: string | null = null;

		if (line.length > 0 && textStart) {
			let keyLength = line.length - keyStart;
			let valueStart = -1;
			let valueLength = 0;
			let commentStart = -1;

			for (let i = 0; i < line.length; i++) {
				if (valueStart < 0 && line[i] === ':') {
					valueStart = i + 1;
					keyLength = i - keyStart;
					valueLength = line.length - i - 1;
				}

				if (commentStart < 0 && line[i] === '#' && (i === 0 || line[i - 1] !== '\\')) {
					commentStart = i + 1;
					if (i <= keyStart + keyLength) {
						keyLength = i - keyStart;
					} else {
						valueLength = i - valueStart;
					}
					break;
				}
			}

			if (keyLength > 0) {
				key = line.slice(keyStart, keyStart + keyLength).trim();
				if (key.length === 0) key = null;
			}

			if (valueStart >= 0) {
				const trimmed = line.slice(valueStart, valueStart + valueLength).trim();
				if (trimmed.length > 0) {
					value = trimmed;
				}
			}

			if (commentStart >= 0) {
				comment = line.slice(commentStart);
			}

			// Process value escapes
			if (value !== null && value.length > 1) {
				// Remove leading/trailing whitespace guards
				let trimLeading = 0;
				let trimTrailing = 0;
				if (value[0] === '\\' && (value[1] === ' ' || value[1] === '\t')) {
					trimLeading = 1;
				}
				if (value[value.length - 1] === '\\' && (value[value.length - 2] === ' ' || value[value.length - 2] === '\t')) {
					trimTrailing = 1;
				}
				if (trimLeading + trimTrailing > 0) {
					value = value.slice(trimLeading, value.length - trimTrailing);
				}

				// Unescape \# -> #
				if (value.includes('\\#')) {
					value = value.replace(/\\#/g, '#');
				}
			}
		} else if (line.length > 0 && !textStart) {
			// Line with only whitespace - treat as blank
		}

		// Blank lines: preserve as null-key nodes for roundtrip fidelity
		if (key === null && comment === null) {
			// Flush pending nodes first
			while (parsedLines.length > 0 && parsedLines[parsedLines.length - 1].level > 0) {
				buildCompletedSubNode(0);
			}
			if (parsedLines.length > 0) {
				buildCompletedSubNode(0);
			}
			for (const node of result[0]) {
				topLevelNodes.push(node);
			}
			result[0].length = 0;

			// Add blank line marker
			topLevelNodes.push({
				key: null,
				value: null,
				comment: null,
				children: [],
				location,
			});
			continue;
		}

		if (key !== null) {
			// Level validation
			if (parsedLines.length > 0 && parsedLines[parsedLines.length - 1].level < level - 1) {
				throw new Error(`Bad indent in miniyaml at ${filename}:${lineNo + 1}`);
			}

			while (parsedLines.length > 0 && parsedLines[parsedLines.length - 1].level > level) {
				buildCompletedSubNode(level);
			}

			parsedLines.push({ level, key, value, comment, location });

			// Yield top-level nodes
			for (const node of result[0]) {
				topLevelNodes.push(node);
			}
			result[0].length = 0;
		}
	}

	// Flush remaining parsed lines
	if (parsedLines.length > 0) {
		buildCompletedSubNode(0);
		for (const node of result[0]) {
			topLevelNodes.push(node);
		}
		result[0].length = 0;
	}

	return topLevelNodes;
}

/**
 * Find a child node by key.
 */
export function findNode(nodes: MiniYamlNode[], key: string): MiniYamlNode | undefined {
	return nodes.find(n => n.key === key);
}

/**
 * Get value of a child node by key, or null if not found.
 */
export function getNodeValue(nodes: MiniYamlNode[], key: string): string | null {
	return findNode(nodes, key)?.value ?? null;
}
