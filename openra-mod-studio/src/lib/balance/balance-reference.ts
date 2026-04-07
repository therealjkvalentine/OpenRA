import type { ReferenceActor, ReferenceWeapon, ReferenceData, MirrorPair } from './balance-types';

// ────────────────────────────────────────────────────────────────────────────
// Stock Red Alert reference actors — sourced from mods/ra/rules/*.yaml
// ────────────────────────────────────────────────────────────────────────────

const ACTORS: ReferenceActor[] = [
	// ── Infantry ──
	{ id: 'E1', name: 'Rifle Infantry', cost: 100, hp: 5000, speed: 54, armorType: 'None', queue: 'Infantry', faction: 'shared', prerequisites: ['~barracks', '~techlevel.infonly'], techTier: 'low', primaryWeapon: 'M1Carbine', secondaryWeapon: null, role: 'anti-infantry' },
	{ id: 'E2', name: 'Grenadier', cost: 160, hp: 5000, speed: 54, armorType: 'None', queue: 'Infantry', faction: 'soviet', prerequisites: ['~barr', '~techlevel.infonly'], techTier: 'low', primaryWeapon: 'Grenade', secondaryWeapon: null, role: 'anti-structure' },
	{ id: 'E3', name: 'Rocket Soldier', cost: 300, hp: 4500, speed: 54, armorType: 'None', queue: 'Infantry', faction: 'shared', prerequisites: ['~barracks', '~techlevel.infonly'], techTier: 'low', primaryWeapon: 'Dragon', secondaryWeapon: 'RedEye', role: 'anti-vehicle' },
	{ id: 'E4', name: 'Flamethrower', cost: 300, hp: 4000, speed: 54, armorType: 'None', queue: 'Infantry', faction: 'soviet', prerequisites: ['~barr', 'ftur', '~techlevel.low'], techTier: 'low', primaryWeapon: 'Flamer', secondaryWeapon: null, role: 'anti-infantry' },
	{ id: 'E6', name: 'Engineer', cost: 500, hp: 3000, speed: 54, armorType: 'None', queue: 'Infantry', faction: 'shared', prerequisites: ['~barracks', '~techlevel.low'], techTier: 'low', primaryWeapon: null, secondaryWeapon: null, role: 'support' },
	{ id: 'E7', name: 'Tanya', cost: 1200, hp: 5000, speed: 54, armorType: 'None', queue: 'Infantry', faction: 'allies', prerequisites: ['~tent', 'atek', '~techlevel.high'], techTier: 'high', primaryWeapon: 'Colt45', secondaryWeapon: null, role: 'commando' },
	{ id: 'DOG', name: 'Attack Dog', cost: 200, hp: 1800, speed: 100, armorType: 'None', queue: 'Infantry', faction: 'soviet', prerequisites: ['~barr', '~techlevel.infonly'], techTier: 'low', primaryWeapon: 'DogJaw', secondaryWeapon: null, role: 'anti-infantry' },
	{ id: 'SHOK', name: 'Shock Trooper', cost: 1200, hp: 8000, speed: 54, armorType: 'None', queue: 'Infantry', faction: 'soviet', prerequisites: ['~barr', 'stek', 'tsla', '~techlevel.high'], techTier: 'high', primaryWeapon: 'PortaTesla', secondaryWeapon: null, role: 'anti-vehicle' },
	{ id: 'MEDI', name: 'Medic', cost: 200, hp: 5000, speed: 54, armorType: 'None', queue: 'Infantry', faction: 'allies', prerequisites: ['~tent', '~techlevel.infonly'], techTier: 'low', primaryWeapon: 'Heal', secondaryWeapon: null, role: 'support' },
	{ id: 'SPY', name: 'Spy', cost: 500, hp: 3000, speed: 54, armorType: 'None', queue: 'Infantry', faction: 'allies', prerequisites: ['~tent', 'atek', '~techlevel.medium'], techTier: 'medium', primaryWeapon: null, secondaryWeapon: null, role: 'support' },
	{ id: 'THF', name: 'Thief', cost: 500, hp: 3000, speed: 54, armorType: 'None', queue: 'Infantry', faction: 'allies', prerequisites: ['~tent', 'atek', '~techlevel.medium'], techTier: 'medium', primaryWeapon: null, secondaryWeapon: null, role: 'support' },

	// ── Vehicles ──
	{ id: 'JEEP', name: 'Ranger', cost: 600, hp: 15000, speed: 164, armorType: 'Light', queue: 'Vehicle', faction: 'allies', prerequisites: ['~vehicles.allies', '~techlevel.low'], techTier: 'low', primaryWeapon: 'M60mg', secondaryWeapon: null, role: 'scout' },
	{ id: '1TNK', name: 'Light Tank', cost: 700, hp: 23000, speed: 113, armorType: 'Heavy', queue: 'Vehicle', faction: 'allies', prerequisites: ['~vehicles.allies', '~techlevel.low'], techTier: 'low', primaryWeapon: '25mm', secondaryWeapon: null, role: 'mainBattle' },
	{ id: '2TNK', name: 'Medium Tank', cost: 800, hp: 36000, speed: 72, armorType: 'Heavy', queue: 'Vehicle', faction: 'allies', prerequisites: ['weap', '~vehicles.allies', '~techlevel.medium'], techTier: 'medium', primaryWeapon: '90mm', secondaryWeapon: null, role: 'mainBattle' },
	{ id: '3TNK', name: 'Heavy Tank', cost: 950, hp: 50000, speed: 64, armorType: 'Heavy', queue: 'Vehicle', faction: 'soviet', prerequisites: ['weap', '~vehicles.soviet', '~techlevel.medium'], techTier: 'medium', primaryWeapon: '105mm', secondaryWeapon: null, role: 'heavy' },
	{ id: '4TNK', name: 'Mammoth Tank', cost: 1700, hp: 60000, speed: 43, armorType: 'Heavy', queue: 'Vehicle', faction: 'soviet', prerequisites: ['weap', 'stek', '~vehicles.soviet', '~techlevel.high'], techTier: 'high', primaryWeapon: '120mm', secondaryWeapon: 'MammothTusk', role: 'heavy' },
	{ id: 'V2RL', name: 'V2 Launcher', cost: 700, hp: 15000, speed: 72, armorType: 'Light', queue: 'Vehicle', faction: 'soviet', prerequisites: ['~vehicles.soviet', '~techlevel.medium'], techTier: 'medium', primaryWeapon: 'SCUD', secondaryWeapon: null, role: 'artillery' },
	{ id: 'ARTY', name: 'Artillery', cost: 600, hp: 7500, speed: 72, armorType: 'Light', queue: 'Vehicle', faction: 'allies', prerequisites: ['~vehicles.allies', '~techlevel.medium'], techTier: 'medium', primaryWeapon: '155mm', secondaryWeapon: null, role: 'artillery' },
	{ id: 'HARV', name: 'Ore Truck', cost: 1400, hp: 60000, speed: 72, armorType: 'Heavy', queue: 'Vehicle', faction: 'shared', prerequisites: ['proc'], techTier: 'low', primaryWeapon: null, secondaryWeapon: null, role: 'economic' },
	{ id: 'MCV', name: 'MCV', cost: 2500, hp: 60000, speed: 28, armorType: 'Heavy', queue: 'Vehicle', faction: 'shared', prerequisites: ['~vehicles', 'stek|atek', '~techlevel.high'], techTier: 'high', primaryWeapon: null, secondaryWeapon: null, role: 'economic' },
	{ id: 'APC', name: 'APC', cost: 600, hp: 20000, speed: 113, armorType: 'Heavy', queue: 'Vehicle', faction: 'allies', prerequisites: ['~vehicles.allies', '~techlevel.low'], techTier: 'low', primaryWeapon: 'M60mg', secondaryWeapon: null, role: 'transport' },
	{ id: 'FTRK', name: 'Mobile Flak', cost: 600, hp: 18000, speed: 109, armorType: 'Light', queue: 'Vehicle', faction: 'soviet', prerequisites: ['~vehicles.soviet', '~techlevel.low'], techTier: 'low', primaryWeapon: 'Stinger', secondaryWeapon: null, role: 'anti-air' },
	{ id: 'MNLY', name: 'Minelayer', cost: 800, hp: 20000, speed: 92, armorType: 'Light', queue: 'Vehicle', faction: 'allies', prerequisites: ['~vehicles.allies', '~techlevel.medium'], techTier: 'medium', primaryWeapon: null, secondaryWeapon: null, role: 'support' },
	{ id: 'MGG', name: 'Mobile Gap Generator', cost: 600, hp: 11000, speed: 56, armorType: 'Light', queue: 'Vehicle', faction: 'allies', prerequisites: ['gap', '~vehicles.allies', '~techlevel.medium'], techTier: 'medium', primaryWeapon: null, secondaryWeapon: null, role: 'support' },

	// ── Aircraft ──
	{ id: 'HELI', name: 'Longbow', cost: 1200, hp: 12500, speed: 186, armorType: 'Light', queue: 'Aircraft', faction: 'allies', prerequisites: ['~afld', 'atek', '~techlevel.medium'], techTier: 'medium', primaryWeapon: 'HellfireAG', secondaryWeapon: 'HellfireAA', role: 'anti-vehicle' },
	{ id: 'HIND', name: 'Hind', cost: 1200, hp: 12500, speed: 186, armorType: 'Light', queue: 'Aircraft', faction: 'soviet', prerequisites: ['~afld', '~techlevel.low'], techTier: 'low', primaryWeapon: 'ChainGun', secondaryWeapon: null, role: 'anti-infantry' },
	{ id: 'MIG', name: 'MiG', cost: 2000, hp: 8000, speed: 320, armorType: 'Light', queue: 'Aircraft', faction: 'soviet', prerequisites: ['~afld', 'stek', '~techlevel.high'], techTier: 'high', primaryWeapon: 'Maverick', secondaryWeapon: null, role: 'anti-structure' },
	{ id: 'YAK', name: 'Yak', cost: 800, hp: 8000, speed: 186, armorType: 'Light', queue: 'Aircraft', faction: 'soviet', prerequisites: ['~afld', '~techlevel.low'], techTier: 'low', primaryWeapon: 'Vulcan', secondaryWeapon: null, role: 'anti-infantry' },

	// ── Ships ──
	{ id: 'SS', name: 'Submarine', cost: 950, hp: 25000, speed: 78, armorType: 'Light', queue: 'Ship', faction: 'soviet', prerequisites: ['spen', '~techlevel.low'], techTier: 'low', primaryWeapon: 'TorpTube', secondaryWeapon: null, role: 'anti-vehicle' },
	{ id: 'DD', name: 'Destroyer', cost: 1000, hp: 40000, speed: 109, armorType: 'Heavy', queue: 'Ship', faction: 'allies', prerequisites: ['syrd', '~techlevel.low'], techTier: 'low', primaryWeapon: 'TurretGun', secondaryWeapon: 'DepthCharge', role: 'mainBattle' },
	{ id: 'CA', name: 'Cruiser', cost: 2000, hp: 80000, speed: 52, armorType: 'Heavy', queue: 'Ship', faction: 'allies', prerequisites: ['syrd', 'atek', '~techlevel.high'], techTier: 'high', primaryWeapon: '8Inch', secondaryWeapon: null, role: 'artillery' },
	{ id: 'MSUB', name: 'Missile Sub', cost: 2000, hp: 40000, speed: 44, armorType: 'Light', queue: 'Ship', faction: 'soviet', prerequisites: ['spen', 'stek', '~techlevel.high'], techTier: 'high', primaryWeapon: 'SubMissile', secondaryWeapon: 'SubMissileAA', role: 'anti-vehicle' },
	{ id: 'PT', name: 'Gunboat', cost: 500, hp: 25000, speed: 113, armorType: 'Light', queue: 'Ship', faction: 'allies', prerequisites: ['syrd', '~techlevel.low'], techTier: 'low', primaryWeapon: 'DepthCharge', secondaryWeapon: null, role: 'anti-vehicle' },
];

// ────────────────────────────────────────────────────────────────────────────
// Stock Red Alert reference weapons — sourced from mods/ra/weapons/*.yaml
// ────────────────────────────────────────────────────────────────────────────

const WEAPONS: ReferenceWeapon[] = [
	// ── Small Caliber ──
	{ id: 'M1Carbine', damage: 1000, reloadDelay: 20, range: 5120, burst: 1, burstDelays: 0, versus: { None: 150, Wood: 30, Light: 40, Heavy: 10, Concrete: 10 }, validTargets: ['Ground', 'Water'] },
	{ id: 'Colt45', damage: 2500, reloadDelay: 20, range: 5120, burst: 1, burstDelays: 0, versus: { None: 200, Wood: 15, Light: 15, Heavy: 10, Concrete: 10 }, validTargets: ['Ground', 'Water'] },
	{ id: 'M60mg', damage: 1000, reloadDelay: 20, range: 5120, burst: 1, burstDelays: 0, versus: { None: 120, Wood: 25, Light: 40, Heavy: 20, Concrete: 10 }, validTargets: ['Ground', 'Water'] },
	{ id: 'Vulcan', damage: 1000, reloadDelay: 20, range: 5120, burst: 1, burstDelays: 0, versus: { None: 200, Wood: 10, Light: 20, Heavy: 10, Concrete: 5 }, validTargets: ['Ground', 'Water'] },
	{ id: 'ChainGun', damage: 1500, reloadDelay: 20, range: 5120, burst: 1, burstDelays: 0, versus: { None: 160, Wood: 30, Light: 40, Heavy: 20, Concrete: 10 }, validTargets: ['Ground', 'Water'] },

	// ── Ballistics (Cannons) ──
	{ id: '25mm', damage: 2500, reloadDelay: 21, range: 4864, burst: 1, burstDelays: 0, versus: { None: 32, Wood: 52, Light: 116, Heavy: 48, Concrete: 32 }, validTargets: ['Ground', 'Water'] },
	{ id: '90mm', damage: 4000, reloadDelay: 50, range: 5632, burst: 1, burstDelays: 0, versus: { None: 30, Wood: 75, Light: 75, Heavy: 115, Concrete: 50 }, validTargets: ['Ground', 'Water'] },
	{ id: '105mm', damage: 4000, reloadDelay: 70, range: 5632, burst: 2, burstDelays: 5, versus: { None: 30, Wood: 75, Light: 75, Heavy: 115, Concrete: 50 }, validTargets: ['Ground', 'Water'] },
	{ id: '120mm', damage: 6000, reloadDelay: 90, range: 5632, burst: 2, burstDelays: 5, versus: { None: 30, Wood: 75, Light: 75, Heavy: 115, Concrete: 50 }, validTargets: ['Ground', 'Water'] },
	{ id: 'TurretGun', damage: 6000, reloadDelay: 30, range: 6656, burst: 1, burstDelays: 0, versus: { None: 30, Wood: 75, Light: 75, Heavy: 115, Concrete: 50 }, validTargets: ['Ground', 'Water'] },
	{ id: '8Inch', damage: 2500, reloadDelay: 250, range: 20480, burst: 2, burstDelays: 3, versus: { None: 90, Wood: 40, Light: 60, Heavy: 25, Concrete: 70 }, validTargets: ['Ground', 'Water'] },

	// ── Artillery ──
	{ id: '155mm', damage: 23000, reloadDelay: 85, range: 12288, burst: 1, burstDelays: 0, versus: { None: 90, Wood: 40, Light: 60, Heavy: 25, Concrete: 70 }, validTargets: ['Ground', 'Water'] },
	{ id: 'SCUD', damage: 4500, reloadDelay: 100, range: 10240, burst: 1, burstDelays: 0, versus: { None: 90, Wood: 100, Light: 70, Heavy: 40, Concrete: 100 }, validTargets: ['Ground', 'Water'] },

	// ── Missiles ──
	{ id: 'Dragon', damage: 5000, reloadDelay: 50, range: 5120, burst: 1, burstDelays: 0, versus: { None: 10, Wood: 74, Light: 34, Heavy: 100, Concrete: 50 }, validTargets: ['Ground', 'Water'] },
	{ id: 'MammothTusk', damage: 5000, reloadDelay: 80, range: 7168, burst: 2, burstDelays: 10, versus: { None: 10, Wood: 74, Light: 34, Heavy: 100, Concrete: 50 }, validTargets: ['Ground', 'Water', 'Air'] },
	{ id: 'Maverick', damage: 7000, reloadDelay: 50, range: 9216, burst: 2, burstDelays: 5, versus: { None: 30, Wood: 90, Light: 90, Heavy: 115, Concrete: 100 }, validTargets: ['Ground', 'Water'] },
	{ id: 'HellfireAG', damage: 5000, reloadDelay: 50, range: 5120, burst: 2, burstDelays: 5, versus: { None: 20, Wood: 80, Light: 80, Heavy: 100, Concrete: 80 }, validTargets: ['Ground', 'Water'] },
	{ id: 'HellfireAA', damage: 3000, reloadDelay: 50, range: 5120, burst: 2, burstDelays: 5, versus: { None: 60, Light: 100, Heavy: 50 }, validTargets: ['Air'] },
	{ id: 'SubMissile', damage: 6000, reloadDelay: 80, range: 8192, burst: 1, burstDelays: 0, versus: { None: 50, Wood: 90, Light: 80, Heavy: 100, Concrete: 80 }, validTargets: ['Ground', 'Water'] },
	{ id: 'SubMissileAA', damage: 3000, reloadDelay: 50, range: 6144, burst: 1, burstDelays: 0, versus: { None: 50, Light: 100, Heavy: 50 }, validTargets: ['Air'] },

	// ── Torpedoes ──
	{ id: 'TorpTube', damage: 5000, reloadDelay: 80, range: 7168, burst: 2, burstDelays: 8, versus: { None: 100, Wood: 80, Light: 100, Heavy: 100, Concrete: 50 }, validTargets: ['Water'] },
	{ id: 'DepthCharge', damage: 4000, reloadDelay: 50, range: 5120, burst: 1, burstDelays: 0, versus: { None: 100, Wood: 60, Light: 100, Heavy: 80, Concrete: 20 }, validTargets: ['Water'] },

	// ── Special ──
	{ id: 'Grenade', damage: 4000, reloadDelay: 60, range: 4096, burst: 1, burstDelays: 0, versus: { None: 80, Wood: 100, Light: 40, Heavy: 20, Concrete: 60 }, validTargets: ['Ground', 'Water'] },
	{ id: 'Flamer', damage: 1000, reloadDelay: 50, range: 3072, burst: 15, burstDelays: 2, versus: { None: 70, Wood: 80, Light: 40, Heavy: 20, Concrete: 10 }, validTargets: ['Ground', 'Water'] },
	{ id: 'DogJaw', damage: 10000, reloadDelay: 20, range: 512, burst: 1, burstDelays: 0, versus: { None: 100, Wood: 0, Light: 0, Heavy: 0, Concrete: 0 }, validTargets: ['Ground'] },
	{ id: 'PortaTesla', damage: 5000, reloadDelay: 50, range: 5120, burst: 1, burstDelays: 0, versus: { None: 100, Wood: 50, Light: 100, Heavy: 100, Concrete: 50 }, validTargets: ['Ground', 'Water'] },
	{ id: 'Heal', damage: 0, reloadDelay: 20, range: 2048, burst: 1, burstDelays: 0, versus: {}, validTargets: ['Ground'] },

	// ── Anti-Air ──
	{ id: 'RedEye', damage: 3000, reloadDelay: 50, range: 7168, burst: 1, burstDelays: 0, versus: { Light: 100 }, validTargets: ['Air'] },
	{ id: 'Stinger', damage: 4000, reloadDelay: 50, range: 8192, burst: 2, burstDelays: 5, versus: { Light: 100, Heavy: 50 }, validTargets: ['Air'] },
	{ id: 'Nike', damage: 5000, reloadDelay: 50, range: 10240, burst: 2, burstDelays: 5, versus: { Light: 100, Heavy: 80 }, validTargets: ['Air'] },
];

// ────────────────────────────────────────────────────────────────────────────
// Global reference stat ranges (for outlier detection)
// ────────────────────────────────────────────────────────────────────────────

export const STAT_RANGES = {
	cost: { min: 100, max: 2500 },
	hp: { min: 1800, max: 80000 },
	speed: { min: 28, max: 320 },     // includes aircraft
	groundSpeed: { min: 28, max: 164 }, // ground units only
	dps: { min: 0, max: 271 },          // 155mm = 23000/85 = 270.6
	range: { min: 512, max: 20480 },    // DogJaw to 8Inch
	groundRange: { min: 512, max: 12288 }, // ground weapon max = 155mm
	sight: { min: 2048, max: 8192 },    // 2c0 to 8c0
};

// ────────────────────────────────────────────────────────────────────────────
// Faction mirror pairs — Allied unit ←→ Soviet counterpart
// ────────────────────────────────────────────────────────────────────────────

export const MIRROR_PAIRS: MirrorPair[] = [
	{ allies: '2TNK', soviet: '3TNK', sharedRole: 'Main battle tank' },
	{ allies: 'ARTY', soviet: 'V2RL', sharedRole: 'Long-range siege' },
	{ allies: 'HELI', soviet: 'HIND', sharedRole: 'Attack helicopter' },
	{ allies: 'JEEP', soviet: 'FTRK', sharedRole: 'Light fast vehicle' },
	{ allies: '1TNK', soviet: 'APC', sharedRole: 'Light armor' },
	{ allies: 'E7', soviet: 'SHOK', sharedRole: 'Elite infantry' },
	{ allies: 'SS', soviet: 'MSUB', sharedRole: 'Submarine' },
];

// ────────────────────────────────────────────────────────────────────────────
// Build and export immutable reference data
// ────────────────────────────────────────────────────────────────────────────

export function getReferenceData(): ReferenceData {
	const actorMap = new Map<string, ReferenceActor>();
	for (const a of ACTORS) actorMap.set(a.id, a);

	const weaponMap = new Map<string, ReferenceWeapon>();
	for (const w of WEAPONS) weaponMap.set(w.id, w);

	return {
		actors: actorMap,
		weapons: weaponMap,
	};
}
