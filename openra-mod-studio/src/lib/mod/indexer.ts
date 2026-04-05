import type { ActorDefinition, SequenceImage, ActorEntry, FactionGroup, QueueGroup, ModIndex } from './types';

const FACTION_PATTERNS: Record<string, string[]> = {
	allies: ['~vehicles.allies', '~structures.allies', '~infantry.allies', '~ships.allies', '~aircraft.allies'],
	soviet: ['~vehicles.soviet', '~structures.soviet', '~infantry.soviet', '~ships.soviet', '~aircraft.soviet'],
};

const FACTION_DISPLAY: Record<string, string> = {
	allies: 'Allies',
	soviet: 'Soviet',
};

/**
 * Build a navigable mod index from parsed rules and sequences.
 */
export function buildModIndex(
	actors: ActorDefinition[],
	sequenceImages: SequenceImage[],
): ModIndex {
	// Build sequence lookup: image id -> SequenceImage
	const seqMap = new Map<string, SequenceImage>();
	for (const img of sequenceImages) {
		seqMap.set(img.id, img);
	}

	// Convert actor definitions to entries with sequence cross-references
	const entries: ActorEntry[] = [];
	const templates: string[] = [];

	for (const actor of actors) {
		// Skip actors without a Buildable trait (not buildable units)
		if (!actor.queue) continue;

		const imageId = actor.id.toLowerCase();
		const seqImage = seqMap.get(imageId);

		const iconSeq = seqImage?.sequences.find(s => s.name === 'icon');
		const idleSeq = seqImage?.sequences.find(s => s.name === 'idle');

		const faction = detectFaction(actor.prerequisites);

		entries.push({
			id: actor.id,
			displayName: actor.displayName ?? actor.id,
			cost: actor.cost,
			queue: actor.queue,
			faction,
			buildPaletteOrder: actor.buildPaletteOrder,
			sequenceImageId: imageId,
			hasIcon: !!iconSeq,
			iconFilename: iconSeq?.filename ?? null,
			bodyFilename: idleSeq?.filename ?? null,
			facings: idleSeq?.facings ?? 1,
			inheritsFrom: actor.inheritsFrom,
		});
	}

	// Group by faction and queue
	const factionMap = new Map<string, ActorEntry[]>();
	const unaffiliated: ActorEntry[] = [];

	for (const entry of entries) {
		if (entry.faction) {
			let list = factionMap.get(entry.faction);
			if (!list) {
				list = [];
				factionMap.set(entry.faction, list);
			}
			list.push(entry);
		} else {
			unaffiliated.push(entry);
		}
	}

	const factions: FactionGroup[] = [];
	for (const [factionId, factionActors] of factionMap) {
		const queues = groupByQueue(factionActors);
		factions.push({
			id: factionId,
			displayName: FACTION_DISPLAY[factionId] ?? factionId,
			queues,
		});
	}

	// Sort factions alphabetically
	factions.sort((a, b) => a.displayName.localeCompare(b.displayName));

	return { factions, unaffiliated: groupByQueue(unaffiliated).flatMap(q => q.actors), templates, allActors: entries };
}

function detectFaction(prerequisites: string[]): string | null {
	for (const [faction, patterns] of Object.entries(FACTION_PATTERNS)) {
		if (prerequisites.some(p => patterns.includes(p))) {
			return faction;
		}
	}
	return null;
}

function groupByQueue(actors: ActorEntry[]): QueueGroup[] {
	const queueMap = new Map<string, ActorEntry[]>();

	for (const actor of actors) {
		const queue = actor.queue ?? 'Other';
		let list = queueMap.get(queue);
		if (!list) {
			list = [];
			queueMap.set(queue, list);
		}
		list.push(actor);
	}

	const groups: QueueGroup[] = [];
	for (const [queueType, queueActors] of queueMap) {
		// Sort by build palette order
		queueActors.sort((a, b) => a.buildPaletteOrder - b.buildPaletteOrder);
		groups.push({ queueType, actors: queueActors });
	}

	// Sort queue groups
	const queueOrder = ['Infantry', 'Vehicle', 'Ship', 'Aircraft', 'Building', 'Defense'];
	groups.sort((a, b) => {
		const ai = queueOrder.indexOf(a.queueType);
		const bi = queueOrder.indexOf(b.queueType);
		return (ai === -1 ? 999 : ai) - (bi === -1 ? 999 : bi);
	});

	return groups;
}
