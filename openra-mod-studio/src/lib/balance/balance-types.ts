export type BalanceSeverity = 'info' | 'warning' | 'critical';

export type ArmorType = 'None' | 'Light' | 'Heavy' | 'Wood' | 'Concrete';
export type TechTier = 'low' | 'medium' | 'high';

export type UnitRole =
	| 'anti-infantry' | 'anti-vehicle' | 'anti-air' | 'anti-structure'
	| 'scout' | 'mainBattle' | 'heavy' | 'artillery'
	| 'support' | 'economic' | 'transport' | 'commando' | 'defense';

export type RuleCategory =
	| 'cost-efficiency' | 'combat-triangle' | 'weapon-balance'
	| 'tech-tree' | 'stat-outlier' | 'role-overlap'
	| 'economic' | 'faction-balance'
	| 'faction-mirror' | 'rps-integrity';

export type BalanceProperty = 'cost' | 'health' | 'speed' | 'armor' | 'weapon' | 'sight';

export interface BalanceWarning {
	id: string;
	ruleId: string;
	ruleName: string;
	actorId: string;
	severity: BalanceSeverity;
	property: BalanceProperty | null;
	message: string;
	suggestion: string;
	details?: string;
	referenceActorId?: string;
}

export interface ReferenceActor {
	id: string;
	name: string;
	cost: number;
	hp: number;
	speed: number;
	armorType: ArmorType;
	queue: string;
	faction: 'allies' | 'soviet' | 'shared';
	prerequisites: string[];
	techTier: TechTier;
	primaryWeapon: string | null;
	secondaryWeapon: string | null;
	role: UnitRole;
}

export interface ReferenceWeapon {
	id: string;
	damage: number;
	reloadDelay: number;
	range: number; // in subcells
	burst: number;
	burstDelays: number;
	versus: Partial<Record<ArmorType, number>>;
	validTargets: string[];
}

export interface CombatProfile {
	actorId: string;
	cost: number;
	hp: number;
	speed: number;
	armorType: ArmorType;
	dps: number;
	range: number;
	secondaryDps: number;
	secondaryRange: number;
	hpPerCost: number;
	dpsPerCost: number;
	techTier: TechTier;
	powerScore: number;
}

export interface MirrorPair {
	allies: string;
	soviet: string;
	sharedRole: string;
}

export interface BalanceRule {
	id: string;
	name: string;
	description: string;
	category: RuleCategory;
	check(ctx: BalanceContext): BalanceWarning[];
}

export interface ReferenceData {
	actors: Map<string, ReferenceActor>;
	weapons: Map<string, ReferenceWeapon>;
}

/** Per-queue statistical distribution computed at analysis time. */
export interface QueueStats {
	hpPerCost: { values: number[]; mean: number; stdDev: number };
	dpsPerCost: { values: number[]; mean: number; stdDev: number };
	powerScore: { values: number[]; mean: number; stdDev: number };
	speed: { values: number[]; mean: number; stdDev: number };
}

/** Which fields on a given actor differ from the reference baseline. */
export type ChangedFields = Set<'cost' | 'health' | 'speed' | 'armorType' | 'weapon' | 'sight'>;

export interface BalanceContext {
	actors: Array<{
		id: string;
		cost: number | null;
		health: number | null;
		speed: number | null;
		armorType: string | null;
		weapon: string | null;
		weaponSecondary: string | null;
		sight: string | null;
		queue: string | null;
		faction: string | null;
		inheritsFrom: string[];
	}>;
	reference: ReferenceData;
	profiles: Map<string, CombatProfile>;
	/** Per-queue statistical distributions computed from ALL actors. */
	queueStats: Map<string, QueueStats>;
	/** IDs of actors the user has explicitly edited. */
	editedActorIds: Set<string>;
	/** Per-actor map of which specific fields differ from reference. */
	changedFields: Map<string, ChangedFields>;
}
