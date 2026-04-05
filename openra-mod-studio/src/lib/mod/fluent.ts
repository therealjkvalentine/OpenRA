/**
 * Parse Fluent (.ftl) files to extract message values.
 * Fluent format:
 *   message-id =
 *       .attribute = Value
 *   message-id = Simple value
 *
 * We only need to extract .name attributes for actor display names.
 */
export function parseFluent(text: string): Map<string, string> {
	const messages = new Map<string, string>();
	const lines = text.split('\n');

	let currentId: string | null = null;

	for (const line of lines) {
		// Skip comments
		if (line.startsWith('#') || line.startsWith('//')) continue;

		// New message: "message-id = value" or "message-id ="
		const messageMatch = line.match(/^([a-zA-Z][a-zA-Z0-9_-]*)\s*=(.*)/);
		if (messageMatch) {
			currentId = messageMatch[1];
			const value = messageMatch[2].trim();
			if (value) {
				messages.set(currentId, value);
			}
			continue;
		}

		// Attribute: "    .attribute = value"
		const attrMatch = line.match(/^\s+\.([a-zA-Z][a-zA-Z0-9_-]*)\s*=\s*(.*)/);
		if (attrMatch && currentId) {
			const attrName = attrMatch[1];
			const attrValue = attrMatch[2].trim();
			messages.set(`${currentId}.${attrName}`, attrValue);
			continue;
		}

		// Continuation line (indented, no dot) - append to current message
		if (currentId && line.match(/^\s+\S/) && !line.match(/^\s+\./)) {
			const existing = messages.get(currentId);
			if (existing) {
				messages.set(currentId, existing + '\n' + line.trim());
			}
		}

		// Blank line resets context
		if (line.trim() === '') {
			currentId = null;
		}
	}

	return messages;
}

/**
 * Resolve a fluent reference key like "actor-1tnk.name" to its display value.
 */
export function resolveFluentName(
	fluentKey: string,
	fluentMessages: Map<string, string>,
): string | null {
	// Try direct lookup: "actor-1tnk.name"
	const value = fluentMessages.get(fluentKey);
	if (value) return value;

	// Try with .name suffix if not already present
	if (!fluentKey.includes('.')) {
		const withName = fluentMessages.get(`${fluentKey}.name`);
		if (withName) return withName;
	}

	return null;
}
