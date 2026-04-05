import type { MiniYamlNode } from '../miniyaml/types';

export interface ModManifest {
	id: string;
	title: string;
	version: string;
	rulesFiles: string[];
	sequenceFiles: string[];
}

export interface ActorDefinition {
	id: string;
	displayName: string | null;
	cost: number | null;
	queue: string | null;
	buildPaletteOrder: number;
	prerequisites: string[];
	inheritsFrom: string[];
	traits: Record<string, MiniYamlNode>;
	rawNode: MiniYamlNode;
}

export interface SequenceImage {
	id: string;
	sequences: SequenceEntry[];
	rawNode: MiniYamlNode;
}

export interface SequenceEntry {
	name: string;
	filename: string | null;
	start: number;
	length: number | null;
	facings: number;
	tick: number;
	rawNode: MiniYamlNode;
}

export interface ActorEntry {
	id: string;
	displayName: string;
	cost: number | null;
	queue: string | null;
	faction: string | null;
	buildPaletteOrder: number;
	sequenceImageId: string;
	hasIcon: boolean;
	iconFilename: string | null;
	bodyFilename: string | null;
	facings: number;
	inheritsFrom: string[];
	// Combat traits
	health: number | null;
	armorType: string | null;
	speed: number | null;
	weapon: string | null;
	weaponSecondary: string | null;
	sight: string | null;
	turnSpeed: number | null;
	turretTurnSpeed: number | null;
}

export interface FactionGroup {
	id: string;
	displayName: string;
	queues: QueueGroup[];
}

export interface QueueGroup {
	queueType: string;
	actors: ActorEntry[];
}

export interface ModIndex {
	factions: FactionGroup[];
	unaffiliated: ActorEntry[];
	templates: string[];
	allActors: ActorEntry[];
}
