import type { ArmorType, TechTier, UnitRole, ReferenceWeapon, QueueStats } from './balance-types';

/**
 * Parse OpenRA cell-notation range string to subcells.
 * "5c512" -> 5*1024 + 512 = 5632
 * "12c0" -> 12288
 * Returns 0 for unparseable input.
 */
export function parseRange(str: string | null | undefined): number {
	if (!str) return 0;
	const s = str.trim();
	const cIdx = s.indexOf('c');
	if (cIdx < 0) {
		const n = parseInt(s, 10);
		return isNaN(n) ? 0 : n;
	}
	const cells = parseInt(s.slice(0, cIdx), 10);
	const sub = parseInt(s.slice(cIdx + 1), 10);
	if (isNaN(cells) || isNaN(sub)) return 0;
	return cells * 1024 + sub;
}

/** Convert subcells to cell count with one decimal. */
export function rangeToCells(subcells: number): number {
	return Math.round((subcells / 1024) * 10) / 10;
}

/** Compute raw DPS from weapon stats. */
export function computeDPS(weapon: ReferenceWeapon): number {
	if (weapon.reloadDelay <= 0) return 0;
	return (weapon.damage * weapon.burst) / weapon.reloadDelay;
}

/** Compute DPS effective against a specific armor type. */
export function computeEffectiveDPS(weapon: ReferenceWeapon, armorType: ArmorType): number {
	const versus = weapon.versus[armorType] ?? 100;
	return computeDPS(weapon) * (versus / 100);
}

/**
 * Derive tech tier from prerequisites array.
 * High: techlevel.high, stek, atek
 * Medium: techlevel.medium, dome, fix, radar
 * Low: everything else
 */
export function deriveTechTier(prerequisites: string[]): TechTier {
	const joined = prerequisites.join(' ').toLowerCase();
	if (joined.includes('techlevel.high') || joined.includes('stek') || joined.includes('atek'))
		return 'high';
	if (joined.includes('techlevel.medium') || joined.includes('dome') || joined.includes('fix') || joined.includes('radar'))
		return 'medium';
	return 'low';
}

/**
 * Heuristic role derivation from weapon Versus values and validTargets.
 */
export function deriveUnitRole(
	weapon: ReferenceWeapon | null,
	queue: string | null,
	actorId: string,
): UnitRole {
	const id = actorId.toUpperCase();

	// Economic units
	if (id === 'HARV' || id === 'MCV') return 'economic';
	if (id.includes('TRNS') || id.includes('LST')) return 'transport';
	if (id === 'E7' || id === 'TANYA') return 'commando';

	if (!weapon) return 'support';

	// Anti-air only
	if (weapon.validTargets.length === 1 && weapon.validTargets[0] === 'Air') return 'anti-air';

	const vs = weapon.versus;
	const vsHeavy = vs.Heavy ?? 100;
	const vsNone = vs.None ?? 100;
	const vsLight = vs.Light ?? 100;

	// Strong against heavy, weak against unarmored = anti-vehicle
	if (vsHeavy >= 80 && vsNone <= 30) return 'anti-vehicle';

	// Strong against unarmored = anti-infantry
	if (vsNone >= 100 && vsHeavy <= 30) return 'anti-infantry';

	// Long range = artillery
	if (weapon.range >= 10240) return 'artillery'; // 10c0+

	// High speed + low cost = scout
	if (queue === 'Vehicle' && id.includes('JEEP')) return 'scout';

	return 'mainBattle';
}

/** Compute mean and standard deviation of an array of numbers. */
export function computeDistribution(values: number[]): { values: number[]; mean: number; stdDev: number } {
	if (values.length === 0) return { values, mean: 0, stdDev: 0 };
	const mean = values.reduce((a, b) => a + b, 0) / values.length;
	const variance = values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length;
	return { values: [...values].sort((a, b) => a - b), mean, stdDev: Math.sqrt(variance) };
}

/** How many standard deviations is value from the mean? */
export function zScore(value: number, dist: { mean: number; stdDev: number }): number {
	if (dist.stdDev === 0) return 0;
	return (value - dist.mean) / dist.stdDev;
}

/**
 * Compute percentile rank (0-100) of value within a sorted numeric array.
 */
export function percentile(value: number, sorted: number[]): number {
	if (sorted.length === 0) return 50;
	let count = 0;
	for (const v of sorted) {
		if (v < value) count++;
	}
	return (count / sorted.length) * 100;
}

/** Normalize a value to 0-100 given a min/max range. */
export function normalize(value: number, min: number, max: number): number {
	if (max <= min) return 50;
	const clamped = Math.max(min, Math.min(max, value));
	return ((clamped - min) / (max - min)) * 100;
}

/** Map armor type string to a numeric armor score. */
export function armorScore(armorType: ArmorType | string | null): number {
	switch (armorType) {
		case 'Heavy': return 80;
		case 'Concrete': return 90;
		case 'Light': return 50;
		case 'Wood': return 30;
		case 'None': return 10;
		default: return 10;
	}
}

/** Time-to-kill in game ticks: targetHP / effective DPS against armorType. */
export function computeTTK(weapon: ReferenceWeapon, targetArmorType: ArmorType, targetHp: number): number {
	const edps = computeEffectiveDPS(weapon, targetArmorType);
	if (edps <= 0) return Infinity;
	return targetHp / edps;
}

/** Find the mirror counterpart actor ID from a mirror pairs list. */
export function findMirrorActor(actorId: string, pairs: Array<{ allies: string; soviet: string }>): string | null {
	for (const p of pairs) {
		if (p.allies === actorId) return p.soviet;
		if (p.soviet === actorId) return p.allies;
	}
	return null;
}

/** Find the mirror pair entry for a given actor. */
export function findMirrorPair(actorId: string, pairs: Array<{ allies: string; soviet: string; sharedRole: string }>): { allies: string; soviet: string; sharedRole: string } | null {
	return pairs.find(p => p.allies === actorId || p.soviet === actorId) ?? null;
}

/** Count weapons effective (>= threshold Versus%) against an armor type. Returns weapon IDs. */
export function countEffectiveWeapons(
	armorType: ArmorType,
	weapons: Map<string, ReferenceWeapon>,
	threshold: number = 60,
): { count: number; weaponIds: string[] } {
	const effective: string[] = [];
	for (const [id, wep] of weapons) {
		if ((wep.versus[armorType] ?? 0) >= threshold) effective.push(id);
	}
	return { count: effective.length, weaponIds: effective };
}

/** Format a number with comma separators. */
export function fmt(n: number): string {
	return Math.round(n).toLocaleString();
}
