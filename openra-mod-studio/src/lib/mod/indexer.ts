import { getNodeValue } from '../miniyaml';
import type { MiniYamlNode } from '../miniyaml';
import type { ActorDefinition, SequenceImage, ActorEntry, FactionGroup, QueueGroup, ModIndex } from './types';

function getVal(trait: MiniYamlNode, key: string): string | null {
	return getNodeValue(trait.children, key);
}

// Faction detection: match prerequisite patterns like ~vehicles.allies, ~infantry.soviet
// Also detect sub-factions (england, france, germany -> allies; ukraine -> soviet)
const ALLIED_SUBFACTIONS = ['allies', 'england', 'france', 'germany'];
const SOVIET_SUBFACTIONS = ['soviet', 'ukraine'];
const QUEUE_PREFIXES = ['vehicles', 'structures', 'infantry', 'ships', 'aircraft'];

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

		// Check for RenderSprites.Image override (e.g., fake buildings use real building sprites)
		const renderSprites = actor.traits['RenderSprites'];
		const imageOverride = renderSprites ? getVal(renderSprites, 'Image') : null;
		const imageId = imageOverride?.toLowerCase() ?? actor.id.toLowerCase();
		const seqImage = seqMap.get(imageId);

		const iconSeq = seqImage?.sequences.find(s => s.name === 'icon');
		const idleSeq = seqImage?.sequences.find(s => s.name === 'idle');

		const faction = detectFaction(actor.prerequisites);

		// Extract combat traits
		const healthTrait = actor.traits['Health'];
		const armorTrait = actor.traits['Armor'];
		const mobileTrait = actor.traits['Mobile'];
		const armamentPrimary = actor.traits['Armament'] ?? actor.traits['Armament@PRIMARY'];
		const armamentSecondary = actor.traits['Armament@SECONDARY'];
		const revealsTrait = actor.traits['RevealsShroud'];
		const turretedTrait = actor.traits['Turreted'];

		const healthVal = healthTrait ? getVal(healthTrait, 'HP') : null;
		const armorType = armorTrait ? getVal(armorTrait, 'Type') : null;
		const speed = mobileTrait ? getVal(mobileTrait, 'Speed') : null;
		const weapon = armamentPrimary ? getVal(armamentPrimary, 'Weapon') : null;
		const weaponSecondary = armamentSecondary ? getVal(armamentSecondary, 'Weapon') : null;
		const sight = revealsTrait ? getVal(revealsTrait, 'Range') : null;
		const turnSpeed = mobileTrait ? getVal(mobileTrait, 'TurnSpeed') : null;
		const turretTurnSpeed = turretedTrait ? getVal(turretedTrait, 'TurnSpeed') : null;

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
			health: healthVal ? parseInt(healthVal, 10) || null : null,
			armorType,
			speed: speed ? parseInt(speed, 10) || null : null,
			weapon,
			weaponSecondary: weaponSecondary ?? null,
			sight,
			turnSpeed: turnSpeed ? parseInt(turnSpeed, 10) || null : null,
			turretTurnSpeed: turretTurnSpeed ? parseInt(turretTurnSpeed, 10) || null : null,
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
	for (const prereq of prerequisites) {
		// Match patterns like ~vehicles.allies, ~infantry.england, ~ships.soviet
		const match = prereq.match(/^~(?:vehicles|structures|infantry|ships|aircraft)\.(\w+)$/);
		if (match) {
			const subfaction = match[1];
			if (ALLIED_SUBFACTIONS.includes(subfaction)) return 'allies';
			if (SOVIET_SUBFACTIONS.includes(subfaction)) return 'soviet';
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
