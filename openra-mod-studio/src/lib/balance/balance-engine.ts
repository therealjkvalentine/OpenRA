import type {
	BalanceContext, BalanceRule, BalanceWarning, ChangedFields, QueueStats,
	CombatProfile, ReferenceData, ArmorType,
} from './balance-types';
import { computeDPS, computeDistribution, deriveTechTier } from './balance-utils';

type ActorLike = BalanceContext['actors'][number];

export function buildCombatProfiles(
	actors: ActorLike[],
	ref: ReferenceData,
): Map<string, CombatProfile> {
	const profiles = new Map<string, CombatProfile>();

	for (const actor of actors) {
		const cost = actor.cost ?? 0;
		const hp = actor.health ?? 0;
		const speed = actor.speed ?? 0;
		const at = (actor.armorType ?? 'None') as ArmorType;

		let dps = 0;
		let range = 0;
		if (actor.weapon) {
			const wep = ref.weapons.get(actor.weapon);
			if (wep) { dps = computeDPS(wep); range = wep.range; }
		}

		let secondaryDps = 0;
		let secondaryRange = 0;
		if (actor.weaponSecondary) {
			const wep2 = ref.weapons.get(actor.weaponSecondary);
			if (wep2) { secondaryDps = computeDPS(wep2); secondaryRange = wep2.range; }
		}

		const hpPerCost = cost > 0 ? hp / cost : 0;
		const dpsPerCost = cost > 0 ? dps / cost : 0;
		const techTier = deriveTechTier(actor.inheritsFrom ?? []);

		const hpNorm = hp / 60000;
		const dpsNorm = dps / 270;
		const spdNorm = speed / 164;
		const powerScore = (hpNorm * 0.4 + dpsNorm * 0.4 + spdNorm * 0.2) * 100;

		profiles.set(actor.id, {
			actorId: actor.id, cost, hp, speed, armorType: at, dps, range,
			secondaryDps, secondaryRange, hpPerCost, dpsPerCost, techTier, powerScore,
		});
	}

	return profiles;
}

/**
 * Compute per-queue statistical distributions from ALL actors (stock + modded).
 * This gives us mean/stddev for each metric per queue, so we can flag outliers.
 */
function computeQueueStats(
	actors: ActorLike[],
	profiles: Map<string, CombatProfile>,
): Map<string, QueueStats> {
	const buckets = new Map<string, { hpc: number[]; dpsc: number[]; pw: number[]; spd: number[] }>();

	for (const actor of actors) {
		if (!actor.queue || actor.cost === null || actor.cost <= 0) continue;
		const p = profiles.get(actor.id);
		if (!p) continue;

		if (!buckets.has(actor.queue)) buckets.set(actor.queue, { hpc: [], dpsc: [], pw: [], spd: [] });
		const b = buckets.get(actor.queue)!;
		if (p.hp > 0) b.hpc.push(p.hpPerCost);
		if (p.dps > 0) b.dpsc.push(p.dpsPerCost);
		b.pw.push(p.powerScore);
		if (p.speed > 0) b.spd.push(p.speed);
	}

	const result = new Map<string, QueueStats>();
	for (const [queue, b] of buckets) {
		result.set(queue, {
			hpPerCost: computeDistribution(b.hpc),
			dpsPerCost: computeDistribution(b.dpsc),
			powerScore: computeDistribution(b.pw),
			speed: computeDistribution(b.spd),
		});
	}
	return result;
}

function computeChangedFields(
	actors: ActorLike[],
	editedIds: Set<string>,
	ref: ReferenceData,
): Map<string, ChangedFields> {
	const result = new Map<string, ChangedFields>();
	const allFields: ChangedFields = new Set(['cost', 'health', 'speed', 'armorType', 'weapon', 'sight']);

	for (const actor of actors) {
		if (!editedIds.has(actor.id)) continue;

		const refActor = ref.actors.get(actor.id);
		if (!refActor) {
			result.set(actor.id, new Set(allFields));
			continue;
		}

		const changed: ChangedFields = new Set();
		if (actor.cost !== null && actor.cost !== refActor.cost) changed.add('cost');
		if (actor.health !== null && actor.health !== refActor.hp) changed.add('health');
		if (actor.speed !== null && actor.speed !== refActor.speed) changed.add('speed');
		if (actor.armorType !== null && actor.armorType !== refActor.armorType) changed.add('armorType');
		if (actor.weapon !== null && actor.weapon !== refActor.primaryWeapon) changed.add('weapon');
		if (actor.sight !== null) changed.add('sight');

		if (changed.size > 0) result.set(actor.id, changed);
	}

	return result;
}

export function runBalanceAnalysis(
	actors: ActorLike[],
	referenceData: ReferenceData,
	rules: BalanceRule[],
	editedActorIds?: string[],
): BalanceWarning[] {
	const profiles = buildCombatProfiles(actors, referenceData);
	const editedSet = new Set(editedActorIds ?? []);
	const changedFields = computeChangedFields(actors, editedSet, referenceData);
	const queueStats = computeQueueStats(actors, profiles);

	const ctx: BalanceContext = {
		actors,
		reference: referenceData,
		profiles,
		queueStats,
		editedActorIds: editedSet,
		changedFields,
	};

	const warnings: BalanceWarning[] = [];

	for (const rule of rules) {
		try {
			warnings.push(...rule.check(ctx));
		} catch (err) {
			warnings.push({
				id: `engine-error:${rule.id}`,
				ruleId: rule.id, ruleName: rule.name,
				actorId: '*', severity: 'info', property: null,
				message: `Balance rule "${rule.name}" threw an error.`,
				suggestion: 'Bug in the balance checker, not your mod.',
				details: String(err),
			});
		}
	}

	const severityOrder: Record<string, number> = { critical: 0, warning: 1, info: 2 };
	warnings.sort((a, b) => {
		const sd = (severityOrder[a.severity] ?? 2) - (severityOrder[b.severity] ?? 2);
		if (sd !== 0) return sd;
		return a.actorId.localeCompare(b.actorId);
	});

	return warnings;
}
