import type { BalanceRule, BalanceWarning, BalanceContext, CombatProfile, ArmorType, ChangedFields, BalanceSeverity } from './balance-types';
import { STAT_RANGES, MIRROR_PAIRS } from './balance-reference';
import {
	percentile, normalize, armorScore, fmt, zScore,
	computeDPS, computeEffectiveDPS, computeTTK, parseRange, rangeToCells,
	findMirrorActor, findMirrorPair, countEffectiveWeapons,
} from './balance-utils';

// ── Helpers ──

function buildable(ctx: BalanceContext) {
	return ctx.actors.filter(a => a.cost !== null && a.cost > 0);
}

function profile(ctx: BalanceContext, id: string): CombatProfile | undefined {
	return ctx.profiles.get(id);
}

function hasChange(ctx: BalanceContext, actorId: string, ...fields: Array<ChangedFields extends Set<infer T> ? T : never>): boolean {
	const c = ctx.changedFields.get(actorId);
	if (!c) return false;
	return fields.some(f => c.has(f));
}

function hasAnyEdits(ctx: BalanceContext): boolean {
	return ctx.changedFields.size > 0;
}

/**
 * Severity based on whether the user edited this actor.
 * Stock outliers = info (known community concern). Edited outliers = warning/critical.
 * Stock warnings only appear after the user has made at least one edit (0 on load).
 */
function sev(ctx: BalanceContext, actorId: string, isExtreme: boolean): BalanceSeverity {
	const edited = ctx.editedActorIds.has(actorId);
	if (!edited) return 'info';
	return isExtreme ? 'critical' : 'warning';
}

/** Only run rule for edited actors OR stock outliers (when edits exist). */
function shouldCheck(ctx: BalanceContext, actorId: string, z: number, threshold: number): boolean {
	if (ctx.editedActorIds.has(actorId)) return true;
	// Stock outliers only surface once the user has started editing
	if (!hasAnyEdits(ctx)) return false;
	return Math.abs(z) >= threshold;
}

// ════════════════════════════════════════════════════════════════════════════
// 1. MIRROR POWER GAP — the core faction balance rule
//    Compares mirrored units. Fires for ALL mirror pairs (stock + edited).
// ════════════════════════════════════════════════════════════════════════════

const mirrorPowerGap: BalanceRule = {
	id: 'mirror-power-gap',
	name: 'Faction Mirror Gap',
	description: 'Mirror counterpart significantly weaker/stronger.',
	category: 'faction-mirror',
	check(ctx) {
		const warnings: BalanceWarning[] = [];
		const seen = new Set<string>();

		for (const actor of buildable(ctx)) {
			const mirrorId = findMirrorActor(actor.id, MIRROR_PAIRS);
			if (!mirrorId || seen.has(actor.id)) continue;

			const pair = findMirrorPair(actor.id, MIRROR_PAIRS)!;
			const ep = profile(ctx, actor.id);
			const mp = profile(ctx, mirrorId);
			if (!ep || !mp || ep.powerScore === 0 || mp.powerScore === 0) continue;

			// Only emit one warning per pair
			seen.add(actor.id);
			seen.add(mirrorId);

			const gap = Math.abs(ep.powerScore - mp.powerScore) / Math.max(ep.powerScore, mp.powerScore);
			const edited = ctx.editedActorIds.has(actor.id) || ctx.editedActorIds.has(mirrorId);
			// Stock pairs only surface after user starts editing (0 on load)
			if (!edited && !hasAnyEdits(ctx)) continue;
			const threshold = edited ? 0.20 : 0.30;
			if (gap < threshold) continue;

			const stronger = ep.powerScore > mp.powerScore ? actor.id : mirrorId;
			const weaker = stronger === actor.id ? mirrorId : actor.id;
			const strongerRef = ctx.reference.actors.get(stronger);
			const weakerRef = ctx.reference.actors.get(weaker);
			const weakerP = ctx.profiles.get(weaker)!;

			const deltaPS = Math.abs(ep.powerScore - mp.powerScore);
			const sugHp = weakerP.hp + Math.round((deltaPS / 100 / 0.4) * 60000);

			const severity: BalanceSeverity = !edited ? 'info' : gap > 0.50 ? 'critical' : 'warning';
			// Attach to whichever actor was edited, or the stronger one
			const attachTo = ctx.editedActorIds.has(actor.id) ? actor.id : ctx.editedActorIds.has(mirrorId) ? mirrorId : stronger;

			warnings.push({
				id: `mirror-power:${pair.allies}:${pair.soviet}`, ruleId: 'mirror-power-gap',
				ruleName: 'Faction Mirror Gap',
				actorId: attachTo,
				severity,
				property: 'health',
				message: `${strongerRef?.name ?? stronger} is ${Math.round(gap * 100)}% more powerful than its ${pair.sharedRole} counterpart ${weakerRef?.name ?? weaker}.`,
				suggestion: `Increase ${weakerRef?.name ?? weaker} HP to ~${fmt(sugHp)} or reduce ${strongerRef?.name ?? stronger} stats.`,
				referenceActorId: attachTo === stronger ? weaker : stronger,
			});
		}
		return warnings;
	},
};

// ════════════════════════════════════════════════════════════════════════════
// 2. MIRROR COST EFFICIENCY — HP/$ and DPS/$ between mirrors
// ════════════════════════════════════════════════════════════════════════════

const mirrorCostEfficiency: BalanceRule = {
	id: 'mirror-cost-efficiency',
	name: 'Mirror Cost Efficiency',
	description: 'Mirror counterpart has much better HP/$ or DPS/$.',
	category: 'faction-mirror',
	check(ctx) {
		const warnings: BalanceWarning[] = [];
		const seen = new Set<string>();

		for (const actor of buildable(ctx)) {
			const mirrorId = findMirrorActor(actor.id, MIRROR_PAIRS);
			if (!mirrorId || seen.has(actor.id)) continue;
			seen.add(actor.id); seen.add(mirrorId);

			const ep = profile(ctx, actor.id);
			const mp = profile(ctx, mirrorId);
			if (!ep || !mp) continue;

			const hpGap = ep.hpPerCost > 0 && mp.hpPerCost > 0
				? Math.abs(ep.hpPerCost - mp.hpPerCost) / Math.max(ep.hpPerCost, mp.hpPerCost) : 0;
			const dpsGap = ep.dpsPerCost > 0 && mp.dpsPerCost > 0
				? Math.abs(ep.dpsPerCost - mp.dpsPerCost) / Math.max(ep.dpsPerCost, mp.dpsPerCost) : 0;

			const maxGap = Math.max(hpGap, dpsGap);
			const edited = ctx.editedActorIds.has(actor.id) || ctx.editedActorIds.has(mirrorId);
			if (!edited && !hasAnyEdits(ctx)) continue;
			const threshold = edited ? 0.35 : 0.65;
			if (maxGap < threshold) continue;

			const pair = findMirrorPair(actor.id, MIRROR_PAIRS)!;
			const moreEff = ep.hpPerCost > mp.hpPerCost ? actor.id : mirrorId;
			const lessEff = moreEff === actor.id ? mirrorId : actor.id;
			const lessRef = ctx.reference.actors.get(lessEff);
			const moreRef = ctx.reference.actors.get(moreEff);
			const moreP = ctx.profiles.get(moreEff)!;
			const lessP = ctx.profiles.get(lessEff)!;
			const sugHp = Math.round(moreP.hpPerCost * lessP.cost);

			const severity: BalanceSeverity = !edited ? 'info' : maxGap > 0.60 ? 'critical' : 'warning';
			const attachTo = ctx.editedActorIds.has(actor.id) ? actor.id : ctx.editedActorIds.has(mirrorId) ? mirrorId : moreEff;

			warnings.push({
				id: `mirror-eff:${pair.allies}:${pair.soviet}`, ruleId: 'mirror-cost-efficiency',
				ruleName: 'Mirror Efficiency Gap',
				actorId: attachTo, severity, property: 'cost',
				message: `${moreRef?.name ?? moreEff} has ${(moreP.hpPerCost / (lessP.hpPerCost || 1)).toFixed(1)}x the HP/cost of ${lessRef?.name ?? lessEff} (${pair.sharedRole}).`,
				suggestion: `Increase ${lessRef?.name ?? lessEff} HP to ~${fmt(sugHp)} or adjust costs.`,
				referenceActorId: attachTo === moreEff ? lessEff : moreEff,
			});
		}
		return warnings;
	},
};

// ════════════════════════════════════════════════════════════════════════════
// 3. QUEUE OUTLIER — z-score based, replaces old HP/cost and DPS/cost curves
//    Flags units that are statistical outliers within their queue.
// ════════════════════════════════════════════════════════════════════════════

const queueOutlier: BalanceRule = {
	id: 'queue-outlier',
	name: 'Queue Outlier',
	description: 'Unit stat is a statistical outlier within its production queue.',
	category: 'cost-efficiency',
	check(ctx) {
		const warnings: BalanceWarning[] = [];
		for (const actor of buildable(ctx)) {
			const p = profile(ctx, actor.id);
			if (!p || !actor.queue) continue;
			const qs = ctx.queueStats.get(actor.queue);
			if (!qs) continue;

			// HP/cost outlier
			if (p.hpPerCost > 0 && qs.hpPerCost.stdDev > 0) {
				const z = zScore(p.hpPerCost, qs.hpPerCost);
				if (shouldCheck(ctx, actor.id, z, 2.4)) {
					if (z > 1.5) {
						warnings.push({
							id: `queue-outlier:${actor.id}:hp`, ruleId: 'queue-outlier',
							ruleName: 'Tanky for Queue',
							actorId: actor.id, severity: sev(ctx, actor.id, z > 2.5), property: 'health',
							message: `HP/cost of ${p.hpPerCost.toFixed(1)} is ${z.toFixed(1)} std devs above ${actor.queue} mean (${qs.hpPerCost.mean.toFixed(1)}).`,
							suggestion: `Average ${actor.queue} HP/cost is ${qs.hpPerCost.mean.toFixed(0)}. Consider reducing HP to ~${fmt(qs.hpPerCost.mean * p.cost)}.`,
						});
					} else if (z < -1.5) {
						warnings.push({
							id: `queue-outlier:${actor.id}:hp`, ruleId: 'queue-outlier',
							ruleName: 'Fragile for Queue',
							actorId: actor.id, severity: sev(ctx, actor.id, z < -2.5), property: 'health',
							message: `HP/cost of ${p.hpPerCost.toFixed(1)} is ${Math.abs(z).toFixed(1)} std devs below ${actor.queue} mean (${qs.hpPerCost.mean.toFixed(1)}).`,
							suggestion: `May feel too fragile for its price. Average is ${qs.hpPerCost.mean.toFixed(0)} HP/$.`,
						});
					}
				}
			}

			// DPS/cost outlier
			if (p.dpsPerCost > 0 && qs.dpsPerCost.stdDev > 0) {
				const z = zScore(p.dpsPerCost, qs.dpsPerCost);
				if (shouldCheck(ctx, actor.id, z, 2.4)) {
					if (z > 1.5) {
						warnings.push({
							id: `queue-outlier:${actor.id}:dps`, ruleId: 'queue-outlier',
							ruleName: 'High DPS for Queue',
							actorId: actor.id, severity: sev(ctx, actor.id, z > 2.5), property: 'weapon',
							message: `DPS/cost of ${p.dpsPerCost.toFixed(3)} is ${z.toFixed(1)} std devs above ${actor.queue} mean (${qs.dpsPerCost.mean.toFixed(3)}).`,
							suggestion: `High firepower per dollar. Average is ${qs.dpsPerCost.mean.toFixed(3)} DPS/$.`,
						});
					}
				}
			}
		}
		return warnings;
	},
};

// ════════════════════════════════════════════════════════════════════════════
// 4. POWER CREEP — cheaper but stronger than another unit in same queue
// ════════════════════════════════════════════════════════════════════════════

const cheaperButStronger: BalanceRule = {
	id: 'cheaper-but-stronger',
	name: 'Power Creep',
	description: 'Unit costs less than another but has higher combat stats.',
	category: 'cost-efficiency',
	check(ctx) {
		const warnings: BalanceWarning[] = [];
		for (const actor of buildable(ctx)) {
			// Only fire for edited actors (stock creep is covered by mirror rules)
			if (!ctx.editedActorIds.has(actor.id)) continue;
			const fields = ctx.changedFields.get(actor.id);
			if (!fields) continue;
			const p = profile(ctx, actor.id);
			if (!p || p.cost === 0) continue;

			for (const [refId, ref] of ctx.reference.actors) {
				if (ref.queue !== actor.queue || ref.role === 'economic' || ref.role === 'support') continue;
				if (p.cost >= ref.cost) continue;
				const refP = ctx.profiles.get(refId);
				if (!refP) continue;

				const hpHigher = fields.has('health') && p.hp > refP.hp * 1.05;
				const dpsHigher = fields.has('weapon') && p.dps > refP.dps * 1.05;
				const justCheaper = fields.has('cost') && !fields.has('health') && !fields.has('weapon');

				if (hpHigher || dpsHigher || justCheaper) {
					const parts: string[] = [];
					if (justCheaper) parts.push('same stats at lower cost');
					if (hpHigher) parts.push('higher HP');
					if (dpsHigher) parts.push('higher DPS');
					warnings.push({
						id: `creep:${actor.id}:${refId}`, ruleId: 'cheaper-but-stronger',
						ruleName: 'Power Creep', actorId: actor.id, severity: 'critical',
						property: hpHigher ? 'health' : dpsHigher ? 'weapon' : 'cost',
						message: `Costs $${fmt(p.cost)} with ${parts.join(' and ')} compared to ${ref.name} ($${fmt(ref.cost)}).`,
						suggestion: `Increase cost above $${fmt(ref.cost)} or reduce stats.`,
						referenceActorId: refId,
					});
					break;
				}
			}
		}
		return warnings;
	},
};

// ════════════════════════════════════════════════════════════════════════════
// 5. COMBAT TRIANGLE — speed/armor/firepower
// ════════════════════════════════════════════════════════════════════════════

const speedArmorFirepowerTriangle: BalanceRule = {
	id: 'speed-armor-firepower-triangle',
	name: 'Combat Triangle',
	description: 'Units should excel at 2 of 3: speed, survivability, firepower.',
	category: 'combat-triangle',
	check(ctx) {
		const warnings: BalanceWarning[] = [];
		for (const actor of buildable(ctx)) {
			// Only for edited actors
			if (!hasChange(ctx, actor.id, 'speed', 'health', 'armorType', 'weapon')) continue;
			const p = profile(ctx, actor.id);
			if (!p || !actor.queue) continue;
			const qs = ctx.queueStats.get(actor.queue);
			if (!qs || qs.dpsPerCost.values.length === 0) continue;

			const spdPct = percentile(p.speed, qs.speed.values);
			const armPct = normalize(armorScore(p.armorType) + (p.hp / 1000), 0, 150);
			const fpPct = percentile(p.dps, qs.dpsPerCost.values.map((_, i) => ctx.profiles.get([...ctx.profiles.keys()][i])?.dps ?? 0));

			if (spdPct > 80 && armPct > 80 && fpPct > 80) {
				warnings.push({
					id: `triangle:${actor.id}`, ruleId: 'speed-armor-firepower-triangle',
					ruleName: 'Excels at Everything', actorId: actor.id, severity: 'critical', property: 'speed',
					message: `Top 20% in speed, armor/HP, AND firepower within ${actor.queue} queue.`,
					suggestion: `Units should pick 2 of 3. Reduce at least one axis.`,
				});
			}
		}
		return warnings;
	},
};

// ════════════════════════════════════════════════════════════════════════════
// 6. NO COUNTER — custom armor with no effective weapon
// ════════════════════════════════════════════════════════════════════════════

const noCounterExists: BalanceRule = {
	id: 'no-counter-exists',
	name: 'No Counter',
	description: 'Custom armor type has no effective weapon counter.',
	category: 'combat-triangle',
	check(ctx) {
		const warnings: BalanceWarning[] = [];
		for (const actor of buildable(ctx)) {
			if (!hasChange(ctx, actor.id, 'armorType')) continue;
			const at = (actor.armorType ?? 'None') as ArmorType;
			if (['None', 'Light', 'Heavy', 'Wood', 'Concrete'].includes(at)) continue;
			const { count } = countEffectiveWeapons(at, ctx.reference.weapons, 60);
			if (count < 2) {
				warnings.push({
					id: `no-counter:${actor.id}`, ruleId: 'no-counter-exists', ruleName: 'No Counter',
					actorId: actor.id, severity: 'warning', property: 'armor',
					message: `No weapon deals >=60% to "${at}" armor.`,
					suggestion: `Use a standard type (Heavy, Light, None).`,
				});
			}
		}
		return warnings;
	},
};

// ════════════════════════════════════════════════════════════════════════════
// 7. UNIT LACKS COUNTER — too few weapons effective + high TTK
// ════════════════════════════════════════════════════════════════════════════

const unitLacksCounter: BalanceRule = {
	id: 'unit-lacks-counter',
	name: 'Insufficient Counters',
	description: 'Too few weapons can effectively damage this unit.',
	category: 'rps-integrity',
	check(ctx) {
		const warnings: BalanceWarning[] = [];
		for (const actor of buildable(ctx)) {
			const p = profile(ctx, actor.id);
			if (!p || p.hp === 0) continue;

			const edited = ctx.editedActorIds.has(actor.id);
			// Stock actors only checked after user starts editing
			if (!edited && !hasAnyEdits(ctx)) continue;
			const at = p.armorType;
			const { weaponIds } = countEffectiveWeapons(at, ctx.reference.weapons, 60);

			let reasonableCount = 0;
			const viableWeapons: string[] = [];
			for (const wepId of weaponIds) {
				const wep = ctx.reference.weapons.get(wepId);
				if (!wep) continue;
				if (computeTTK(wep, at, p.hp) < 300) { reasonableCount++; viableWeapons.push(wepId); }
			}

			const thresh = edited ? 3 : 1;
			if (reasonableCount < thresh) {
				warnings.push({
					id: `lacks-counter:${actor.id}`, ruleId: 'unit-lacks-counter',
					ruleName: reasonableCount === 0 ? 'Uncounterable' : 'Few Counters',
					actorId: actor.id,
					severity: sev(ctx, actor.id, reasonableCount < 2),
					property: 'health',
					message: `Only ${reasonableCount} weapon(s) can kill in <12s: ${viableWeapons.join(', ') || 'none'}.`,
					suggestion: reasonableCount === 0
						? `Virtually uncounterable. Use standard armor or reduce HP.`
						: `Consider reducing HP or switching armor type.`,
				});
			}
		}
		return warnings;
	},
};

// ════════════════════════════════════════════════════════════════════════════
// 8. COUNTER WEAKENED — previously effective counter now much slower
// ════════════════════════════════════════════════════════════════════════════

const counterWeakened: BalanceRule = {
	id: 'counter-weakened',
	name: 'Counter Weakened',
	description: 'Counter now takes much longer to kill.',
	category: 'rps-integrity',
	check(ctx) {
		const warnings: BalanceWarning[] = [];
		for (const actor of buildable(ctx)) {
			if (!hasChange(ctx, actor.id, 'armorType', 'health')) continue;
			const refActor = ctx.reference.actors.get(actor.id);
			if (!refActor) continue;
			const p = profile(ctx, actor.id);
			if (!p) continue;

			const weakened: Array<{ wepId: string; oldTTK: number; newTTK: number; ratio: number }> = [];
			for (const [wepId, wep] of ctx.reference.weapons) {
				if ((wep.versus[refActor.armorType] ?? 0) < 60) continue;
				const oldTTK = computeTTK(wep, refActor.armorType, refActor.hp);
				const newTTK = computeTTK(wep, p.armorType, p.hp);
				if (oldTTK <= 0 || !isFinite(oldTTK)) continue;
				const ratio = newTTK / oldTTK;
				if (ratio > 2.0) weakened.push({ wepId, oldTTK, newTTK, ratio });
			}
			if (weakened.length === 0) continue;
			weakened.sort((a, b) => b.ratio - a.ratio);
			const worst = weakened[0];
			const worstWep = ctx.reference.weapons.get(worst.wepId)!;
			const newEdps = computeEffectiveDPS(worstWep, p.armorType);
			const preserveHp = newEdps > 0 ? Math.round(worst.oldTTK * newEdps) : 0;

			warnings.push({
				id: `counter-weakened:${actor.id}:${worst.wepId}`, ruleId: 'counter-weakened',
				ruleName: 'Counter Weakened', actorId: actor.id,
				severity: worst.ratio > 3.0 ? 'critical' : 'warning',
				property: hasChange(ctx, actor.id, 'armorType') ? 'armor' : 'health',
				message: `${worst.wepId} now takes ${worst.ratio.toFixed(1)}x longer to kill (${Math.round(worst.oldTTK)} -> ${Math.round(worst.newTTK)} ticks). ${weakened.length} counter(s) weakened.`,
				suggestion: preserveHp > 0
					? `At ${p.armorType} armor, HP ~${fmt(preserveHp)} would maintain original kill time.`
					: `Revert armor or reduce HP.`,
			});
		}
		return warnings;
	},
};

// ════════════════════════════════════════════════════════════════════════════
// 9. DOMINANCE DETECTION — 1v1 simulation vs opposing faction
// ════════════════════════════════════════════════════════════════════════════

const dominanceDetection: BalanceRule = {
	id: 'dominance-detection',
	name: 'Dominance',
	description: 'Unit beats all same-tier opposing units.',
	category: 'rps-integrity',
	check(ctx) {
		const warnings: BalanceWarning[] = [];
		for (const actor of buildable(ctx)) {
			const p = profile(ctx, actor.id);
			if (!p || !actor.faction || actor.faction === 'shared' || p.dps === 0) continue;

			const edited = ctx.editedActorIds.has(actor.id);
			if (!edited && !hasAnyEdits(ctx)) continue;
			const opposingFaction = actor.faction.toLowerCase() === 'allies' ? 'soviet' : 'allies';

			const lossesTo: string[] = [];
			let winsAgainst = 0;

			for (const [refId, ref] of ctx.reference.actors) {
				if (ref.faction !== opposingFaction && ref.faction !== 'shared') continue;
				if (ref.techTier !== p.techTier) continue;
				if (ref.cost > p.cost * 1.5 || !ref.primaryWeapon) continue;

				const op = ctx.profiles.get(refId);
				if (!op || op.dps === 0) continue;

				const editedWep = ctx.reference.weapons.get(actor.weapon ?? '');
				const oppWep = ctx.reference.weapons.get(ref.primaryWeapon);
				if (!editedWep || !oppWep) continue;

				const eTTK = computeTTK(editedWep, op.armorType, op.hp);
				const oTTK = computeTTK(oppWep, p.armorType, p.hp);

				if (eTTK < oTTK) winsAgainst++;
				else lossesTo.push(ref.name);
			}

			const total = winsAgainst + lossesTo.length;
			if (total < 3) continue;

			if (lossesTo.length === 0) {
				warnings.push({
					id: `dominance:${actor.id}`, ruleId: 'dominance-detection',
					ruleName: 'Dominates All', actorId: actor.id,
					severity: sev(ctx, actor.id, true), property: 'health',
					message: `Beats every ${p.techTier}-tier ${opposingFaction} unit in 1v1 (${winsAgainst}/${total}).`,
					suggestion: `No ${opposingFaction} counter at this price. Reduce stats or buff opposing unit.`,
				});
			} else if (lossesTo.length === 1 && edited) {
				warnings.push({
					id: `dominance:${actor.id}`, ruleId: 'dominance-detection',
					ruleName: 'Nearly Dominant', actorId: actor.id,
					severity: 'warning', property: 'health',
					message: `Beats ${winsAgainst}/${total} ${opposingFaction} units. Only counter: ${lossesTo[0]}.`,
					suggestion: `Single counter is fragile. Consider reducing power.`,
				});
			}
		}
		return warnings;
	},
};

// ════════════════════════════════════════════════════════════════════════════
// 10. FACTION COUNTER COVERAGE — global check
// ════════════════════════════════════════════════════════════════════════════

const factionCounterCoverage: BalanceRule = {
	id: 'faction-counter-coverage',
	name: 'Faction Counter Coverage',
	description: 'Faction lacks weapons against an armor type.',
	category: 'rps-integrity',
	check(ctx) {
		const warnings: BalanceWarning[] = [];
		const armorTypes: ArmorType[] = ['None', 'Light', 'Heavy'];

		for (const at of armorTypes) {
			for (const faction of ['allies', 'soviet']) {
				const factionWeapons = new Set<string>();
				for (const [, ref] of ctx.reference.actors) {
					const f = ref.faction === 'shared' ? faction : ref.faction;
					if (f !== faction) continue;
					if (ref.primaryWeapon) factionWeapons.add(ref.primaryWeapon);
					if (ref.secondaryWeapon) factionWeapons.add(ref.secondaryWeapon);
				}
				for (const actor of buildable(ctx)) {
					const f = actor.faction === 'shared' ? faction : (actor.faction?.toLowerCase() ?? '');
					if (f !== faction) continue;
					if (actor.weapon) factionWeapons.add(actor.weapon);
					if (actor.weaponSecondary) factionWeapons.add(actor.weaponSecondary);
				}

				let hasCounter = false;
				for (const wepId of factionWeapons) {
					const wep = ctx.reference.weapons.get(wepId);
					if (wep && (wep.versus[at] ?? 0) >= 60) { hasCounter = true; break; }
				}

				if (!hasCounter) {
					warnings.push({
						id: `coverage:${faction}:${at}`, ruleId: 'faction-counter-coverage',
						ruleName: 'Missing Counter', actorId: '*',
						severity: hasAnyEdits(ctx) ? 'warning' : 'info',
						property: null,
						message: `${faction.charAt(0).toUpperCase() + faction.slice(1)} has no weapon effective (>=60%) against ${at} armor.`,
						suggestion: `Ensure at least one ${faction} unit has high Versus: ${at}.`,
					});
				}
			}
		}
		return warnings;
	},
};

// ════════════════════════════════════════════════════════════════════════════
// 11. FACTION ROLE GAP — missing anti-infantry/vehicle/air
// ════════════════════════════════════════════════════════════════════════════

const factionRoleGap: BalanceRule = {
	id: 'faction-role-gap',
	name: 'Faction Role Gap',
	description: 'Faction missing key combat role.',
	category: 'faction-balance',
	check(ctx) {
		const warnings: BalanceWarning[] = [];
		const requiredRoles = ['anti-infantry', 'anti-vehicle', 'anti-air'] as const;
		const factionRoles = new Map<string, Set<string>>();

		const addRole = (faction: string, weapon: string | null) => {
			if (!faction || !weapon) return;
			const wep = ctx.reference.weapons.get(weapon);
			if (!wep) return;
			const factions = faction === 'shared' ? ['allies', 'soviet'] : [faction.toLowerCase()];
			for (const f of factions) {
				if (!factionRoles.has(f)) factionRoles.set(f, new Set());
				if ((wep.versus.None ?? 0) >= 80) factionRoles.get(f)!.add('anti-infantry');
				if ((wep.versus.Heavy ?? 0) >= 60) factionRoles.get(f)!.add('anti-vehicle');
				if (wep.validTargets.includes('Air')) factionRoles.get(f)!.add('anti-air');
			}
		};

		for (const [, ref] of ctx.reference.actors) {
			addRole(ref.faction, ref.primaryWeapon);
			addRole(ref.faction, ref.secondaryWeapon);
		}
		for (const actor of buildable(ctx)) {
			if (actor.faction) {
				addRole(actor.faction, actor.weapon);
				addRole(actor.faction, actor.weaponSecondary);
			}
		}

		for (const [faction, roles] of factionRoles) {
			for (const role of requiredRoles) {
				if (!roles.has(role)) {
					warnings.push({
						id: `role-gap:${faction}:${role}`, ruleId: 'faction-role-gap', ruleName: 'Missing Role',
						actorId: '*', severity: hasAnyEdits(ctx) ? 'warning' : 'info', property: null,
						message: `${faction.charAt(0).toUpperCase() + faction.slice(1)} lacks a strong ${role} unit.`,
						suggestion: `Add a unit or modify Versus values for the ${role} role.`,
					});
				}
			}
		}
		return warnings;
	},
};

// ════════════════════════════════════════════════════════════════════════════
// 12-17. EDITED-ONLY RULES (only fire for user-modified actors)
// ════════════════════════════════════════════════════════════════════════════

const extremeWeaponDamage: BalanceRule = {
	id: 'extreme-weapon-damage', name: 'Extreme DPS', description: 'DPS far above stock max.', category: 'weapon-balance',
	check(ctx) {
		const warnings: BalanceWarning[] = [];
		const maxDps = STAT_RANGES.dps.max;
		for (const actor of buildable(ctx)) {
			if (!hasChange(ctx, actor.id, 'weapon')) continue;
			const p = profile(ctx, actor.id);
			if (!p || p.dps === 0) continue;
			if (p.dps > maxDps * 2) {
				warnings.push({ id: `extreme-dps:${actor.id}`, ruleId: 'extreme-weapon-damage', ruleName: 'Extreme DPS', actorId: actor.id, severity: 'critical', property: 'weapon', message: `DPS of ${Math.round(p.dps)} is >2x stock max (~${Math.round(maxDps)}).`, suggestion: `Reduce damage or increase reload delay.` });
			} else if (p.dps > maxDps * 1.5) {
				warnings.push({ id: `extreme-dps:${actor.id}`, ruleId: 'extreme-weapon-damage', ruleName: 'High DPS', actorId: actor.id, severity: 'warning', property: 'weapon', message: `DPS of ${Math.round(p.dps)} exceeds 1.5x stock max.`, suggestion: `Consider game pacing impact.` });
			}
		}
		return warnings;
	},
};

const rangeOutlier: BalanceRule = {
	id: 'range-outlier', name: 'Range Outlier', description: 'Extreme weapon range.', category: 'weapon-balance',
	check(ctx) {
		const warnings: BalanceWarning[] = [];
		for (const actor of buildable(ctx)) {
			if (!hasChange(ctx, actor.id, 'weapon') || !actor.weapon || actor.queue === 'Aircraft') continue;
			const p = profile(ctx, actor.id);
			if (!p || p.range === 0) continue;
			if (p.range > 16384) {
				warnings.push({ id: `range:${actor.id}`, ruleId: 'range-outlier', ruleName: 'Extreme Range', actorId: actor.id, severity: 'warning', property: 'weapon', message: `Range ${rangeToCells(p.range)} cells. Stock max: 12.`, suggestion: `Add MinRange to create vulnerability.` });
			}
		}
		return warnings;
	},
};

const missingPrerequisites: BalanceRule = {
	id: 'missing-prerequisites', name: 'Missing Tech Gate', description: 'Powerful unit at low tech.', category: 'tech-tree',
	check(ctx) {
		const warnings: BalanceWarning[] = [];
		for (const actor of buildable(ctx)) {
			if (!hasChange(ctx, actor.id, 'cost', 'health', 'speed', 'weapon')) continue;
			const p = profile(ctx, actor.id);
			if (!p || !actor.queue) continue;
			const qs = ctx.queueStats.get(actor.queue);
			if (!qs) continue;
			const pct = percentile(p.powerScore, qs.powerScore.values);
			if (pct >= 85 && p.techTier === 'low') {
				warnings.push({ id: `prereq:${actor.id}`, ruleId: 'missing-prerequisites', ruleName: 'Missing Tech Gate', actorId: actor.id, severity: 'critical', property: 'cost', message: `Top ${Math.round(100 - pct)}% power in ${actor.queue} at low tech tier.`, suggestion: `Add ~techlevel.medium or structure requirement.` });
			}
		}
		return warnings;
	},
};

const visionRangeOutlier: BalanceRule = {
	id: 'vision-range-outlier', name: 'Vision Range', description: 'Excessive sight.', category: 'tech-tree',
	check(ctx) {
		const warnings: BalanceWarning[] = [];
		for (const actor of buildable(ctx)) {
			if (!hasChange(ctx, actor.id, 'sight') || actor.queue === 'Aircraft' || !actor.sight) continue;
			const range = parseRange(actor.sight);
			if (range > 12288) {
				warnings.push({ id: `vision:${actor.id}`, ruleId: 'vision-range-outlier', ruleName: 'Extreme Vision', actorId: actor.id, severity: 'warning', property: 'sight', message: `Vision ${rangeToCells(range)} cells. Ground norm: 5-8.`, suggestion: `Reduce to 8c0 or below.` });
			}
		}
		return warnings;
	},
};

const statOutsideRange: BalanceRule = {
	id: 'stat-outside-range', name: 'Stat Outlier', description: 'Stat outside stock range.', category: 'stat-outlier',
	check(ctx) {
		const warnings: BalanceWarning[] = [];
		for (const actor of buildable(ctx)) {
			const fields = ctx.changedFields.get(actor.id);
			if (!fields) continue;
			const p = profile(ctx, actor.id);
			if (!p) continue;
			const checks: Array<{ field: 'cost' | 'health' | 'speed'; name: string; val: number; range: { min: number; max: number } }> = [];
			if (fields.has('cost')) checks.push({ field: 'cost', name: 'Cost', val: p.cost, range: STAT_RANGES.cost });
			if (fields.has('health')) checks.push({ field: 'health', name: 'HP', val: p.hp, range: STAT_RANGES.hp });
			if (fields.has('speed')) checks.push({ field: 'speed', name: 'Speed', val: p.speed, range: actor.queue === 'Aircraft' ? STAT_RANGES.speed : STAT_RANGES.groundSpeed });
			for (const c of checks) {
				if (c.val === 0) continue;
				if (c.val > c.range.max * 2) {
					warnings.push({ id: `outlier:${actor.id}:${c.field}`, ruleId: 'stat-outside-range', ruleName: `Extreme ${c.name}`, actorId: actor.id, severity: c.val > c.range.max * 3 ? 'critical' : 'warning', property: c.field, message: `${c.name} of ${fmt(c.val)} exceeds stock range (${fmt(c.range.min)}-${fmt(c.range.max)}).`, suggestion: `Reduce to within stock range.` });
				}
			}
		}
		return warnings;
	},
};

const harvesterCostChange: BalanceRule = {
	id: 'harvester-cost-change', name: 'Economic Unit Cost', description: 'Harvester/MCV cost impact.', category: 'economic',
	check(ctx) {
		const warnings: BalanceWarning[] = [];
		const econ: Record<string, { refCost: number; min: number; desc: string }> = { 'HARV': { refCost: 1400, min: 1000, desc: 'Ore Truck' }, 'MCV': { refCost: 2500, min: 1800, desc: 'MCV' } };
		for (const actor of ctx.actors) {
			if (!hasChange(ctx, actor.id, 'cost')) continue;
			const e = econ[actor.id.toUpperCase()];
			if (!e || actor.cost === null) continue;
			if (actor.cost < e.min) {
				warnings.push({ id: `econ:${actor.id}`, ruleId: 'harvester-cost-change', ruleName: `Cheap ${e.desc}`, actorId: actor.id, severity: 'warning', property: 'cost', message: `${e.desc} at $${fmt(actor.cost)} (stock: $${fmt(e.refCost)}).`, suggestion: `Accelerates expansion. Stock is $${fmt(e.refCost)}.` });
			}
		}
		return warnings;
	},
};

// ════════════════════════════════════════════════════════════════════════════
export const ALL_BALANCE_RULES: BalanceRule[] = [
	mirrorPowerGap, mirrorCostEfficiency,
	queueOutlier, cheaperButStronger,
	speedArmorFirepowerTriangle, noCounterExists,
	unitLacksCounter, counterWeakened, dominanceDetection, factionCounterCoverage,
	factionRoleGap,
	extremeWeaponDamage, rangeOutlier, missingPrerequisites, visionRangeOutlier,
	statOutsideRange, harvesterCostChange,
];
