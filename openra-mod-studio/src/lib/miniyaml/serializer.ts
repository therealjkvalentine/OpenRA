import type { MiniYamlNode } from './types';

/**
 * Serialize a MiniYaml node tree back to text.
 * Matches the output of OpenRA.Game/MiniYaml.cs ToLines() (lines 663-675).
 */
export function serializeMiniYaml(nodes: MiniYamlNode[]): string {
	const lines: string[] = [];
	serializeNodes(nodes, 0, lines);
	return lines.join('\n') + '\n';
}

function serializeNodes(nodes: MiniYamlNode[], depth: number, lines: string[]): void {
	for (const node of nodes) {
		// Blank line marker (null key, null value, null comment)
		if (node.key === null && node.value === null && node.comment === null) {
			lines.push('');
			continue;
		}

		const indent = '\t'.repeat(depth);
		const hasKey = node.key !== null && node.key.length > 0;
		const hasValue = node.value !== null && node.value.length > 0;
		const hasComment = node.comment !== null;

		// Escape # in values
		const escapedValue = hasValue ? node.value!.replace(/#/g, '\\#') : '';

		let line = indent;
		line += hasKey ? node.key + ':' : '';
		line += hasValue ? ' ' + escapedValue : '';
		line += hasComment ? (hasKey || hasValue ? ' ' : '') + '#' + node.comment : '';

		lines.push(line);

		if (node.children.length > 0) {
			serializeNodes(node.children, depth + 1, lines);
		}
	}
}
