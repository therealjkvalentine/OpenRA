import { useState, useRef, useEffect, useCallback } from 'react';
import type { ActorEntry } from '../../lib/mod/types';

// ── Enums for dropdown fields ──
const ARMOR_TYPES = ['None', 'Light', 'Heavy', 'Wood', 'Concrete'];
const LOCOMOTORS = ['wheeled', 'tracked', 'heavytracked', 'heavywheeled', 'lighttracked', 'foot', 'naval', 'lcraft'];
const CARGO_TYPES = ['Infantry', 'Vehicle'];
const VOICE_SETS = ['VehicleVoice', 'GenericVoice', 'EngineerVoice', 'MechanicVoice', 'TanyaVoice', 'SpyVoice', 'ThiefVoice', 'MedicVoice', 'DogVoice', 'ShokVoice'];
const OWNER_LOST_ACTIONS = ['Kill', 'ChangeOwner', 'Dispose'];

// ── Colors (match existing RA theme) ──
const C = {
	accent: '#d4a843',
	text: '#e8dcc8',
	textDim: '#8a7e6b',
	textMuted: '#a89880',
	surface: '#321e1e',
	surfaceHover: '#3d2626',
	border: '#4a2828',
	borderLight: '#301818',
	panelBg: '#2a1818',
	inputBg: '#3a2020',
	inputBorder: '#5a3838',
	overrideBg: 'rgba(212,168,67,.15)',
	overrideBorder: '#d4a843',
	// Source colors
	srcSelf: '#d4a843',
	srcVehicle: '#7ee787',
	srcTracked: '#79c0ff',
	srcExists: '#79c0ff',
	srcExperience: '#e3b341',
	srcAutotarget: '#f78166',
	srcIron: '#ffa657',
	srcBounty: '#d2a8ff',
	srcSelectable: '#a89880',
	srcHandicaps: '#8a7e6b',
};

type SourceType = 'self' | 'vehicle' | 'tracked' | 'exists' | 'experience' | 'autotarget' | 'iron' | 'bounty' | 'selectable' | 'handicaps';

const SOURCE_COLORS: Record<SourceType, string> = {
	self: C.srcSelf, vehicle: C.srcVehicle, tracked: C.srcTracked, exists: C.srcExists,
	experience: C.srcExperience, autotarget: C.srcAutotarget, iron: C.srcIron,
	bounty: C.srcBounty, selectable: C.srcSelectable, handicaps: C.srcHandicaps,
};
const SOURCE_LABELS: Record<SourceType, string> = {
	self: '1TNK', vehicle: '^Vehicle', tracked: '^Tracked', exists: '^ExistsInWorld',
	experience: '^GainsExp', autotarget: '^AutoTarget', iron: '^IronCurtain',
	bounty: '^GlobalBounty', selectable: '^Selectable', handicaps: '^Handicaps',
};

// ── Shared field state (for sync between summary and trait tree) ──
function useFieldStore(actor: ActorEntry) {
	const [values, setValues] = useState<Record<string, string>>({});
	const originals = useRef<Record<string, string>>({});

	useEffect(() => {
		const init: Record<string, string> = {
			cost: String(actor.cost ?? 0),
			hp: String(actor.health ?? 0),
			armor: actor.armorType ?? 'None',
			weapon: actor.weapon ?? '',
			turretspeed: String(actor.turretTurnSpeed ?? 28),
			speed: String(actor.speed ?? 0),
			locomotor: 'tracked',
			bodyturn: String(actor.turnSpeed ?? 20),
			sightrange: actor.sight ?? '5c0',
			minsight: '4c0',
			prereqs: '~vehicles.allies, ~techlevel.low',
			repairactors: 'fix',
			cargotype: 'Vehicle',
			// Vet values (from ^GainsExperience defaults)
			xp1: '200', xp2: '400', xp3: '800', xp4: '1600',
			dmg1: '95', dmg2: '90', dmg3: '85', dmg4: '75',
			fp1: '105', fp2: '110', fp3: '120', fp4: '130',
			sp1: '105', sp2: '110', sp3: '120', sp4: '140',
			rl1: '95', rl2: '90', rl3: '85', rl4: '75',
			healpct: '5', healdelay: '100',
		};
		originals.current = { ...init };
		setValues(init);
	}, [actor.id]);

	const get = useCallback((field: string) => values[field] ?? '', [values]);
	const set = useCallback((field: string, val: string) => {
		setValues(prev => ({ ...prev, [field]: val }));
	}, []);
	const getOriginal = useCallback((field: string) => originals.current[field] ?? '', []);
	const isChanged = useCallback((field: string) => values[field] !== originals.current[field], [values]);
	const reset = useCallback((field: string) => {
		setValues(prev => ({ ...prev, [field]: originals.current[field] ?? '' }));
	}, []);

	return { get, set, getOriginal, isChanged, reset };
}

// ── Standalone Traits tab (kept for backwards compat but delegates to AllTraitsTree) ──
export function TraitEditor({ actor }: { actor: ActorEntry }) {
	return (
		<div style={{ overflow: 'auto', height: '100%', padding: '4px 0' }}>
			<AllTraitsTree actor={actor} />
		</div>
	);
}

// ── All Traits Tree (embeddable in Properties tab) ──
export function AllTraitsTree({ actor }: { actor: ActorEntry }) {
	const fields = useFieldStore(actor);
	SOURCE_LABELS.self = actor.id;

	return (
		<>
			<div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '10px 0 4px' }}>
				<span style={{ fontSize: 10, fontWeight: 700, color: C.textDim, whiteSpace: 'nowrap' }}>ALL TRAITS</span>
				<div style={{ flex: 1, height: 1, background: C.border }} />
			</div>
			<TraitSection title="Health & Armor" count={10}>
				<TraitRow name="Health" tip="Total HP. Destroyed at zero." source="self" fields={fields} fieldMap={{ HP: { field: 'hp', type: 'int', min: 1 } }} />
				<TraitRow name="Armor" tip="Damage lookup class for weapon warheads." source="self" fields={fields} fieldMap={{ Type: { field: 'armor', type: 'select', options: ARMOR_TYPES } }} />
				<TraitRow name="DmgMult@IRONCURTAIN" tip="Incoming damage while Iron Curtain active. 0 = invincible." source="iron" inherited condition="invulnerability" fieldMap={{ Mod: { type: 'int', min: 0, max: 200, defaultVal: '0' } }} fields={fields} />
				<TraitRow name="DmgMult@RANK-1" tip="Incoming damage at vet rank 1." source="experience" inherited condition="rank-vet == 1" fields={fields} fieldMap={{ Mod: { field: 'dmg1', type: 'int', min: 0, max: 200 } }} />
				<TraitRow name="DmgMult@RANK-2" tip="Incoming damage at vet rank 2." source="experience" inherited condition="rank-vet == 2" fields={fields} fieldMap={{ Mod: { field: 'dmg2', type: 'int', min: 0, max: 200 } }} />
				<TraitRow name="DmgMult@RANK-3" tip="Incoming damage at vet rank 3." source="experience" inherited condition="rank-vet == 3" fields={fields} fieldMap={{ Mod: { field: 'dmg3', type: 'int', min: 0, max: 200 } }} />
				<TraitRow name="DmgMult@RANK-ELITE" tip="Incoming damage at elite." source="experience" inherited condition="rank-elite" fields={fields} fieldMap={{ Mod: { field: 'dmg4', type: 'int', min: 0, max: 200 } }} />
				<TraitRow name="ChangesHealth@ELITE" tip="HP regen at elite. Pauses after damage." source="experience" inherited condition="rank-elite" fields={fields} fieldMap={{ Step: { field: 'healpct', type: 'int' }, Dly: { field: 'healdelay', type: 'int' } }} />
				<TraitRow name="HandicapDmgMult" tip="Difficulty handicap damage scale." source="handicaps" inherited defaults fields={fields} />
				<TraitRow name="GrantCond@DAMAGED" tip='Grants "damaged" at HP thresholds for repair targeting.' source="vehicle" inherited fields={fields} fieldMap={{ States: { type: 'text', defaultVal: 'Light, Medium, Heavy, Critical' } }} />
			</TraitSection>

			<TraitSection title="Weapons & Firepower" count={8}>
				<TraitRow name="Armament" tip="Primary weapon from weapons.yaml." source="self" fields={fields} fieldMap={{ W: { field: 'weapon', type: 'text' }, Rec: { type: 'int', defaultVal: '85' }, Rcv: { type: 'int', defaultVal: '25' } }} />
				<TraitRow name="Turreted" tip="Independent turret rotation speed." source="self" fields={fields} fieldMap={{ Turn: { field: 'turretspeed', type: 'int', min: 1 } }} />
				<TraitRow name="AttackTurreted" tip="Enables turret-based attack." source="self" defaults fields={fields} />
				<TraitRow name="FPMult@RANK-1..ELITE" tip="Outgoing damage per vet rank." source="experience" inherited fields={fields} fieldMap={{ '': { field: 'fp1', type: 'int' }, ' ': { field: 'fp2', type: 'int' }, '  ': { field: 'fp3', type: 'int' }, '   ': { field: 'fp4', type: 'int' } }} vetPercent />
				<TraitRow name="ReloadMult@RANK-1..ELITE" tip="Shot interval. Lower = faster." source="experience" inherited fields={fields} fieldMap={{ '': { field: 'rl1', type: 'int' }, ' ': { field: 'rl2', type: 'int' }, '  ': { field: 'rl3', type: 'int' }, '   ': { field: 'rl4', type: 'int' } }} vetPercent />
				<TraitRow name="HandicapFPMult" tip="Difficulty handicap firepower." source="handicaps" inherited defaults fields={fields} />
				<TraitRow name="FireWarheadsOnDeath" tip="Explosion warhead on death." source="vehicle" inherited fields={fields} fieldMap={{ W: { type: 'text', defaultVal: 'UnitExplodeSmall' } }} />
				<TraitRow name="WithMuzzleOverlay" tip="Muzzle flash on fire." source="self" defaults fields={fields} />
			</TraitSection>

			<TraitSection title="Movement" count={6}>
				<TraitRow name="Mobile" tip="Speed, locomotor, turn speed." source="self" fields={fields} fieldMap={{ Spd: { field: 'speed', type: 'int', min: 0 }, Loc: { field: 'locomotor', type: 'select', options: LOCOMOTORS }, Turn: { field: 'bodyturn', type: 'int', min: 1 } }} extraSources={['tracked', 'vehicle']} />
				<TraitRow name="SpdMult@RANK-1..ELITE" tip="Speed bonus per vet rank. Elite = 40%." source="experience" inherited fields={fields} fieldMap={{ '': { field: 'sp1', type: 'int' }, ' ': { field: 'sp2', type: 'int' }, '  ': { field: 'sp3', type: 'int' }, '   ': { field: 'sp4', type: 'int' } }} vetPercent />
				<TraitRow name="Passenger" tip="Cargo classification for transports." source="vehicle" inherited fields={fields} fieldMap={{ Type: { field: 'cargotype', type: 'select', options: CARGO_TYPES } }} />
				<TraitRow name="Chronoshiftable" tip="Can be teleported by Chronosphere." source="vehicle" inherited defaults fields={fields} />
				<TraitRow name="Parachutable" tip="Can be paradropped. Dies on impassable." source="vehicle" inherited fields={fields} fieldMap={{ Fall: { type: 'int', defaultVal: '26', min: 1 } }} />
				<TraitRow name="HandicapProdTime" tip="Difficulty handicap build time." source="handicaps" inherited defaults fields={fields} />
			</TraitSection>

			<TraitSection title="Vision" count={4}>
				<TraitRow name="RevealsShroud" tip="Fog reveal range." source="self" fields={fields} fieldMap={{ R: { field: 'sightrange', type: 'text' }, Min: { field: 'minsight', type: 'text' } }} />
				<TraitRow name="RevealsShroud@GAP" tip="Counter-Gap Generator reveal." source="self" fields={fields} fieldMap={{ R: { type: 'text', defaultVal: '4c0' } }} />
				<TraitRow name="HiddenUnderFog" tip="Invisible to enemies in fog." source="vehicle" inherited defaults fields={fields} />
				<TraitRow name="AppearsOnRadar" tip="Minimap dot." source="exists" inherited defaults fields={fields} />
			</TraitSection>

			<TraitSection title="AI & Targeting" count={7}>
				<TraitRow name="AutoTarget" tip="Auto-fires without orders." source="autotarget" inherited fields={fields} fieldMap={{ Cond: { type: 'text', defaultVal: 'stance-attackanything' } }} />
				<TraitRow name="AutoPriority@DEFAULT" tip="Default targets. No buildings." source="autotarget" inherited fields={fields} fieldMap={{ Valid: { type: 'text', defaultVal: 'Inf, Veh, Ship, UW, Def, Mine' } }} />
				<TraitRow name="AutoPriority@ATTACKANY" tip="Expanded targets + structures." source="autotarget" inherited condition="attackany || assault" fields={fields} fieldMap={{ Valid: { type: 'text', defaultVal: '+ Structure' } }} />
				<TraitRow name="AttackMove" tip="Ctrl+click attack-move." source="autotarget" inherited fields={fields} fieldMap={{ Cond: { type: 'text', defaultVal: 'assault-move' } }} />
				<TraitRow name="Targetable" tip="What weapon types can hit this." source="vehicle" inherited condition="!parachute" fields={fields} fieldMap={{ Types: { type: 'text', defaultVal: 'GroundActor, Vehicle' } }} />
				<TraitRow name="Guard" tip="Can guard other units." source="vehicle" inherited defaults fields={fields} />
				<TraitRow name="Huntable" tip="AI can hunt this unit." source="vehicle" inherited defaults fields={fields} />
			</TraitSection>

			<TraitSection title="Capture & Repair" count={4}>
				<TraitRow name="CaptureManager" tip="Engineer capture with pause condition." source="vehicle" inherited fields={fields} fieldMap={{ Cond: { type: 'text', defaultVal: 'being-captured' } }} />
				<TraitRow name="Capturable" tip="Engineers can capture. Cancels orders." source="vehicle" inherited fields={fields} fieldMap={{ Types: { type: 'text', defaultVal: 'vehicle' } }} />
				<TraitRow name="Repairable" tip="Can repair at Service Depot." source="vehicle" inherited fields={fields} fieldMap={{ Actors: { field: 'repairactors', type: 'text' } }} />
				<TraitRow name="Targetable@REPAIR" tip="Repair target type when damaged." source="vehicle" inherited condition="damaged" fields={fields} fieldMap={{ Types: { type: 'text', defaultVal: 'Repair' } }} />
			</TraitSection>

			<TraitSection title="Veterancy" count={5}>
				<TraitRow name="GainsExperience" tip="XP thresholds for rank-veteran stacks." source="experience" inherited fields={fields} fieldMap={{ '': { field: 'xp1', type: 'int' }, '/': { field: 'xp2', type: 'int' }, '//': { field: 'xp3', type: 'int' }, '///': { field: 'xp4', type: 'int' } }} />
				<TraitRow name="GrantCond@ELITE" tip="Elite condition at 4 stacks." source="experience" inherited condition="vet >= 4" defaults fields={fields} />
				<TraitRow name="GivesExperience" tip="XP awarded to killer." source="exists" inherited fields={fields} fieldMap={{ Mod: { type: 'int', defaultVal: '1', min: 0 } }} />
				<TraitRow name="GivesBounty" tip="Cash to killer when global-bounty active." source="bounty" inherited defaults condition="global-bounty" fields={fields} />
				<TraitRow name="ProducibleWithLevel" tip="Upgraded factory = start at vet 1." source="self" fields={fields} fieldMap={{ Prereqs: { type: 'text', defaultVal: 'vehicles.upgraded' } }} />
			</TraitSection>

			<TraitSection title="Production" count={3}>
				<TraitRow name="Buildable" tip="Production tab and prerequisites." source="self" fields={fields} fieldMap={{ Q: { type: 'text', defaultVal: 'Vehicle' }, Ord: { type: 'int', defaultVal: '120' }, Pre: { field: 'prereqs', type: 'text' } }} />
				<TraitRow name="Valued" tip="Build cost, refund, bounty base." source="self" fields={fields} fieldMap={{ Cost: { field: 'cost', type: 'int', min: 0 } }} />
				<TraitRow name="MustBeDestroyed" tip="Counts for win condition." source="vehicle" inherited defaults fields={fields} />
			</TraitSection>

			<TraitSection title="Special Abilities" count={2}>
				<TraitRow name="ExtCond@INVULN" tip="Accepts Iron Curtain invulnerability." source="iron" inherited defaults fields={fields} />
				<TraitRow name="TimedCondBar" tip="Countdown bar while invulnerable." source="iron" inherited defaults fields={fields} />
			</TraitSection>

			<TraitSection title="UI & Metadata" count={7}>
				<TraitRow name="Tooltip" tip="Hover display name." source="self" fields={fields} fieldMap={{ N: { type: 'text', defaultVal: `actor-${actor.id.toLowerCase()}.name` } }} />
				<TraitRow name="Selectable" tip="Selection priority and bounds." source="selectable" inherited fields={fields} fieldMap={{ Pri: { type: 'int', defaultVal: '10' }, Bounds: { type: 'text', defaultVal: '1024,1024' } }} />
				<TraitRow name="OwnerLostAction" tip="On owner eliminated." source="vehicle" inherited fields={fields} fieldMap={{ Act: { type: 'select', options: OWNER_LOST_ACTIONS, defaultVal: 'Kill' } }} />
				<TraitRow name="Voiced" tip="Voice line set." source="vehicle" inherited fields={fields} fieldMap={{ Set: { type: 'select', options: VOICE_SETS, defaultVal: 'VehicleVoice' } }} />
				<TraitRow name="CaptureNotify" tip="Audio on capture." source="vehicle" inherited fields={fields} fieldMap={{ Snd: { type: 'text', defaultVal: 'UnitStolen' } }} />
				<TraitRow name="MapEditorData" tip="Editor category." source="vehicle" inherited defaults fields={fields} />
				<TraitRow name="ScriptTriggers" tip="Lua hooks for events." source="exists" inherited defaults fields={fields} />
			</TraitSection>
			<div style={{ height: 16 }} />
		</>
	);
}

// ── Summary Panel (unused, kept for reference) ──
function SummaryPanel({ actor, fields }: { actor: ActorEntry; fields: ReturnType<typeof useFieldStore> }) {
	return (
		<div style={{ margin: '4px 6px', background: C.surface, border: `1px solid ${C.border}`, borderRadius: 6, overflow: 'hidden' }}>
			<SummaryGroup label="Economy">
				<SummaryRow label="Cost" tip="Credits to build. Also determines build time and bounty." field="cost" type="int" min={0} fields={fields} />
				<SummaryRow label="Prerequisites" tip="Required buildings and tech level." field="prereqs" fields={fields} />
			</SummaryGroup>
			<SummaryGroup label="Combat">
				<SummaryRow label="HP" tip="Total hit points. Destroyed at zero." field="hp" type="int" min={1} fields={fields} />
				<SummarySelect label="Armor Type" tip="Damage lookup class." field="armor" options={ARMOR_TYPES} fields={fields} />
				<SummaryRow label="Weapon" tip="Primary weapon ID from weapons.yaml." field="weapon" fields={fields} />
				<SummaryRow label="Turret Turn" tip="Turret rotation deg/tick." field="turretspeed" type="int" min={1} fields={fields} />
			</SummaryGroup>
			<SummaryGroup label="Movement">
				<SummaryRow label="Speed" tip="Movement speed world-dist/tick." field="speed" type="int" min={0} fields={fields} />
				<SummarySelect label="Locomotor" tip="Terrain passability rules." field="locomotor" options={LOCOMOTORS} fields={fields} />
				<SummaryRow label="Body Turn" tip="Hull rotation deg/tick." field="bodyturn" type="int" min={1} fields={fields} />
			</SummaryGroup>
			<SummaryGroup label="Vision">
				<SummaryRow label="Sight Range" tip="Max fog reveal distance." field="sightrange" fields={fields} />
				<SummaryRow label="Min Sight" tip="Inner edge of vision ring." field="minsight" fields={fields} />
			</SummaryGroup>
			<SummaryGroup label="Interactions">
				<SummarySelect label="Capturable" tip="Whether engineers can capture." field="" options={['Yes', 'No']} fields={fields} staticVal="Yes" />
				<SummaryRow label="Repair At" tip="Building type for repairs." field="repairactors" fields={fields} />
				<SummarySelect label="Cargo Type" tip="Transport classification." field="cargotype" options={CARGO_TYPES} fields={fields} />
			</SummaryGroup>
		</div>
	);
}

function SummaryGroup({ label, children, noBorder }: { label: string; children: React.ReactNode; noBorder?: boolean }) {
	return (
		<div style={{ borderBottom: noBorder ? 'none' : `1px solid ${C.borderLight}` }}>
			<div style={{ fontSize: 9, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.5px', color: C.textDim, padding: '5px 8px 0' }}>{label}</div>
			{children}
		</div>
	);
}

function SummaryRow({ label, tip, field, type, min, fields }: {
	label: string; tip: string; field: string; type?: string; min?: number;
	fields: ReturnType<typeof useFieldStore>;
}) {
	return (
		<div style={{ display: 'flex', alignItems: 'center', padding: '2px 8px', gap: 4 }}>
			<TipLabel label={label} tip={tip} />
			<InlineEdit field={field} type={type} min={min} fields={fields} />
		</div>
	);
}

function SummarySelect({ label, tip, field, options, fields, staticVal }: {
	label: string; tip: string; field: string; options: string[];
	fields: ReturnType<typeof useFieldStore>; staticVal?: string;
}) {
	const val = staticVal ?? fields.get(field);
	return (
		<div style={{ display: 'flex', alignItems: 'center', padding: '2px 8px', gap: 4 }}>
			<TipLabel label={label} tip={tip} />
			{staticVal ? (
				<span style={{ fontFamily: 'var(--mono)', fontSize: 10, color: C.text }}>{staticVal}</span>
			) : (
				<select
					value={val}
					onChange={e => fields.set(field, e.target.value)}
					style={{
						background: 'transparent', border: '1px solid transparent', borderRadius: 3,
						padding: '0 14px 0 3px', fontFamily: "'SF Mono','Cascadia Code','Fira Code',monospace",
						fontSize: 10, color: C.text, outline: 'none', cursor: 'pointer',
						appearance: 'none', WebkitAppearance: 'none',
						backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='8' height='5'%3E%3Cpath d='M0 0l4 5 4-5z' fill='%238a7e6b'/%3E%3C/svg%3E\")",
						backgroundRepeat: 'no-repeat', backgroundPosition: 'right 3px center',
					}}
				>
					{options.map(o => <option key={o} value={o} style={{ background: C.surface, color: C.text }}>{o}</option>)}
				</select>
			)}
		</div>
	);
}

function TipLabel({ label, tip }: { label: string; tip: string }) {
	const [show, setShow] = useState(false);
	return (
		<span
			style={{ fontSize: 10, color: C.textMuted, width: 72, flexShrink: 0, cursor: 'default', position: 'relative' }}
			onMouseEnter={() => setShow(true)} onMouseLeave={() => setShow(false)}
		>
			{label}
			{show && (
				<div style={{
					position: 'absolute', left: 0, bottom: 'calc(100% + 4px)',
					background: '#3d2626', border: `1px solid ${C.border}`, borderRadius: 5,
					padding: '6px 10px', fontSize: 10, fontWeight: 400, color: C.textMuted,
					lineHeight: 1.4, width: 220, whiteSpace: 'normal', zIndex: 200,
					boxShadow: '0 3px 12px rgba(0,0,0,.5)', pointerEvents: 'none',
				}}>{tip}</div>
			)}
		</span>
	);
}

function InlineEdit({ field, type, min, max, fields, style: extraStyle }: {
	field: string; type?: string; min?: number; max?: number;
	fields: ReturnType<typeof useFieldStore>; style?: React.CSSProperties;
}) {
	const ref = useRef<HTMLSpanElement>(null);
	const val = fields.get(field);

	useEffect(() => {
		if (ref.current && ref.current.textContent !== val) {
			ref.current.textContent = val;
		}
	}, [val]);

	const handleInput = () => {
		if (ref.current) {
			fields.set(field, ref.current.textContent ?? '');
		}
	};

	const handleBlur = () => {
		if (!ref.current) return;
		let text = ref.current.textContent ?? '';
		if (type === 'int') {
			let v = parseInt(text, 10);
			if (isNaN(v)) v = parseInt(fields.getOriginal(field), 10);
			if (min !== undefined) v = Math.max(min, v);
			if (max !== undefined) v = Math.min(max, v);
			text = String(v);
			ref.current.textContent = text;
		}
		fields.set(field, text);
	};

	const handleKeyDown = (e: React.KeyboardEvent) => {
		if (e.key === 'Enter') { e.preventDefault(); ref.current?.blur(); }
	};

	const handlePaste = (e: React.ClipboardEvent) => {
		e.preventDefault();
		const text = e.clipboardData.getData('text').replace(/[\r\n]/g, ' ').trim();
		document.execCommand('insertText', false, text);
	};

	return (
		<span
			ref={ref}
			contentEditable
			suppressContentEditableWarning
			onInput={handleInput}
			onBlur={handleBlur}
			onKeyDown={handleKeyDown}
			onPaste={handlePaste}
			style={{
				fontFamily: "'SF Mono','Cascadia Code','Fira Code',monospace",
				fontSize: 10, color: C.text, background: 'transparent',
				border: '1px solid transparent', borderRadius: 3,
				padding: '0 3px', outline: 'none', cursor: 'text',
				display: 'inline-block', minWidth: 16, whiteSpace: 'nowrap',
				transition: 'all .1s', ...extraStyle,
			}}
			onMouseEnter={e => { e.currentTarget.style.borderColor = 'rgba(212,168,67,.2)'; e.currentTarget.style.background = 'rgba(212,168,67,.04)'; }}
			onMouseLeave={e => { if (document.activeElement !== e.currentTarget) { e.currentTarget.style.borderColor = 'transparent'; e.currentTarget.style.background = 'transparent'; } }}
			onFocus={e => { e.currentTarget.style.borderColor = C.accent; e.currentTarget.style.background = 'rgba(212,168,67,.08)'; }}
		>
			{val}
		</span>
	);
}

function VetCell({ field, fields, suffix }: { field: string; fields: ReturnType<typeof useFieldStore>; suffix?: string }) {
	return (
		<span style={{ fontFamily: "'SF Mono','Cascadia Code','Fira Code',monospace", fontSize: 10, color: C.textMuted }}>
			<InlineEdit field={field} type="int" fields={fields} style={{ fontSize: 10 }} />{suffix}
		</span>
	);
}

// ── Trait Section (collapsible) ──
function TraitSection({ title, count, children }: { title: string; count: number; children: React.ReactNode }) {
	const [open, setOpen] = useState(false);
	return (
		<div>
			<div
				onClick={() => setOpen(!open)}
				style={{
					display: 'flex', alignItems: 'center', padding: '3px 6px', gap: 4,
					cursor: 'pointer', borderRadius: 3, userSelect: 'none',
					transition: 'background .1s',
				}}
				onMouseEnter={e => { e.currentTarget.style.background = C.surface; }}
				onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}
			>
				<span style={{ fontSize: 9, color: C.textDim, transition: 'transform .15s', transform: open ? 'rotate(90deg)' : 'none', width: 10, textAlign: 'center' }}>&#9654;</span>
				<span style={{ fontSize: 10, fontWeight: 600, color: C.text }}>{title}</span>
				<span style={{ fontSize: 9, color: C.textDim, marginLeft: 'auto' }}>{count}</span>
			</div>
			{open && <div>{children}</div>}
		</div>
	);
}

// ── Trait Row ──
interface FieldDef {
	field?: string; type?: string; options?: string[];
	min?: number; max?: number; defaultVal?: string;
}

function TraitRow({ name, tip, source, inherited, condition, defaults, fields, fieldMap, extraSources, vetPercent }: {
	name: string; tip: string; source: SourceType; inherited?: boolean; condition?: string;
	defaults?: boolean; fields: ReturnType<typeof useFieldStore>;
	fieldMap?: Record<string, FieldDef>; extraSources?: SourceType[]; vetPercent?: boolean;
}) {
	// Track override state per-row for non-synced fields
	const [localOverride, setLocalOverride] = useState(false);
	const [localVals, setLocalVals] = useState<Record<string, string>>({});

	// Check if any synced field in this row has changed
	const syncedChanged = fieldMap ? Object.values(fieldMap).some(fd => fd.field && fields.isChanged(fd.field)) : false;
	const isOverridden = inherited && (syncedChanged || localOverride);

	const handleLocalChange = (key: string, val: string) => {
		setLocalVals(prev => ({ ...prev, [key]: val }));
		// Check if it differs from default
		const fd = fieldMap?.[key];
		const orig = fd?.defaultVal ?? '';
		if (val !== orig) setLocalOverride(true);
		else {
			// Check all local vals
			const allDefault = Object.entries(fieldMap ?? {}).every(([k, f]) => {
				if (f.field) return !fields.isChanged(f.field);
				const lv = k === key ? val : (localVals[k] ?? f.defaultVal ?? '');
				return lv === (f.defaultVal ?? '');
			});
			if (allDefault) setLocalOverride(false);
		}
	};

	const handleReset = () => {
		if (fieldMap) {
			Object.entries(fieldMap).forEach(([k, fd]) => {
				if (fd.field) fields.reset(fd.field);
				else setLocalVals(prev => ({ ...prev, [k]: fd.defaultVal ?? '' }));
			});
		}
		setLocalOverride(false);
	};

	return (
		<div
			style={{
				display: 'flex', alignItems: 'center', gap: 3, padding: '1px 4px 1px 18px',
				borderRadius: 2, fontSize: 10, minHeight: 20, transition: 'background .1s',
				background: isOverridden ? C.overrideBg : 'transparent',
				borderLeft: isOverridden ? `2px solid ${C.overrideBorder}` : '2px solid transparent',
			}}
			onMouseEnter={e => { if (!isOverridden) e.currentTarget.style.background = C.surfaceHover; }}
			onMouseLeave={e => { if (!isOverridden) e.currentTarget.style.background = 'transparent'; }}
		>
			{/* Trait name with tooltip - shrinks first when narrow */}
			<TraitName name={name} tip={tip} />

			{/* Reset button */}
			{isOverridden && (
				<button
					onClick={handleReset}
					style={{
						fontSize: 8, color: C.accent, background: 'transparent',
						border: `1px solid rgba(212,168,67,.3)`, borderRadius: 3,
						padding: '0 3px', cursor: 'pointer', whiteSpace: 'nowrap', flexShrink: 0,
					}}
				>Reset</button>
			)}

			{/* Props/values area - LEFTMOST after name, always visible */}
			<span style={{ fontFamily: "'SF Mono','Cascadia Code','Fira Code',monospace", fontSize: 9, color: C.textMuted, whiteSpace: 'nowrap', flexShrink: 0 }}>
				{defaults ? (
					<span style={{ color: C.textDim }}>defaults</span>
				) : fieldMap ? (
					Object.entries(fieldMap).map(([key, fd], i) => {
						const showKey = key.trim() !== '';
						if (vetPercent) {
							return (
								<span key={i}>
									{i > 0 && ' '}
									{fd.field ? (
										<InlineEdit field={fd.field} type={fd.type} min={fd.min} max={fd.max} fields={fields} style={{ fontSize: 9 }} />
									) : (
										<LocalEdit value={localVals[key] ?? fd.defaultVal ?? ''} onChange={v => handleLocalChange(key, v)} type={fd.type} min={fd.min} max={fd.max} />
									)}
								</span>
							);
						}
						return (
							<span key={i}>
								{i > 0 && ' '}
								{showKey && <span style={{ color: C.textDim }}>{key}: </span>}
								{fd.field ? (
									<InlineEdit field={fd.field} type={fd.type} min={fd.min} max={fd.max} fields={fields} style={{ fontSize: 9 }} />
								) : fd.type === 'select' && fd.options ? (
									<select
										value={localVals[key] ?? fd.defaultVal ?? fd.options[0]}
										onChange={e => handleLocalChange(key, e.target.value)}
										style={{
											background: 'transparent', border: '1px solid transparent', borderRadius: 3,
											padding: '0 12px 0 2px', fontFamily: "'SF Mono','Cascadia Code','Fira Code',monospace",
											fontSize: 9, color: C.text, outline: 'none', cursor: 'pointer',
											appearance: 'none', WebkitAppearance: 'none',
											backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='7' height='4'%3E%3Cpath d='M0 0l3.5 4 3.5-4z' fill='%238a7e6b'/%3E%3C/svg%3E\")",
											backgroundRepeat: 'no-repeat', backgroundPosition: 'right 2px center',
										}}
									>
										{fd.options.map(o => <option key={o} value={o} style={{ background: C.surface, color: C.text }}>{o}</option>)}
									</select>
								) : (
									<LocalEdit value={localVals[key] ?? fd.defaultVal ?? ''} onChange={v => handleLocalChange(key, v)} type={fd.type} min={fd.min} max={fd.max} />
								)}
							</span>
						);
					})
				) : null}
				{vetPercent && <span>%</span>}
			</span>

			{/* Spacer pushes badges/conditions to the right */}
			<span style={{ flex: 1 }} />

			{/* Source badges + condition - rightmost, hidden first on narrow */}
			{condition && (
				<span style={{
					fontSize: 8, background: 'rgba(138,126,107,.08)', border: '1px solid rgba(138,126,107,.15)',
					borderRadius: 3, padding: '0 3px', color: C.textDim, fontFamily: "'SF Mono','Cascadia Code','Fira Code',monospace",
					whiteSpace: 'nowrap', flexShrink: 1, overflow: 'hidden',
				}}>{condition}</span>
			)}
			{extraSources?.map(s => <SourceBadge key={s} type={s} />)}
			<SourceBadge type={source} />
		</div>
	);
}

function TraitName({ name, tip }: { name: string; tip: string }) {
	const [show, setShow] = useState(false);
	return (
		<span
			style={{
				fontFamily: "'SF Mono','Cascadia Code','Fira Code',monospace",
				fontSize: 9, fontWeight: 600, color: C.text, whiteSpace: 'nowrap',
				cursor: 'default', flexShrink: 1, minWidth: 40, overflow: 'hidden', textOverflow: 'ellipsis',
				position: 'relative',
			}}
			onMouseEnter={() => setShow(true)} onMouseLeave={() => setShow(false)}
		>
			{name}
			{show && (
				<div style={{
					position: 'absolute', left: 0, bottom: 'calc(100% + 4px)',
					background: '#3d2626', border: `1px solid ${C.border}`, borderRadius: 5,
					padding: '6px 10px', fontFamily: "-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif",
					fontSize: 10, fontWeight: 400, color: C.textMuted, lineHeight: 1.4,
					width: 240, whiteSpace: 'normal', zIndex: 200,
					boxShadow: '0 3px 12px rgba(0,0,0,.5)', pointerEvents: 'none',
				}}>{tip}</div>
			)}
		</span>
	);
}

function SourceBadge({ type }: { type: SourceType }) {
	const color = SOURCE_COLORS[type];
	return (
		<span style={{
			fontSize: 7, fontWeight: 700, padding: '0 3px', borderRadius: 5,
			letterSpacing: '.2px', whiteSpace: 'nowrap', flexShrink: 0,
			background: `${color}15`, color,
		}}>{SOURCE_LABELS[type]}</span>
	);
}

function LocalEdit({ value, onChange, type, min, max }: {
	value: string; onChange: (v: string) => void; type?: string; min?: number; max?: number;
}) {
	const ref = useRef<HTMLSpanElement>(null);

	useEffect(() => {
		if (ref.current && ref.current.textContent !== value) {
			ref.current.textContent = value;
		}
	}, [value]);

	const handleInput = () => { if (ref.current) onChange(ref.current.textContent ?? ''); };

	const handleBlur = () => {
		if (!ref.current) return;
		let text = ref.current.textContent ?? '';
		if (type === 'int') {
			let v = parseInt(text, 10);
			if (isNaN(v)) v = parseInt(value, 10) || 0;
			if (min !== undefined) v = Math.max(min, v);
			if (max !== undefined) v = Math.min(max, v);
			text = String(v);
			ref.current.textContent = text;
		}
		onChange(text);
	};

	return (
		<span
			ref={ref}
			contentEditable
			suppressContentEditableWarning
			onInput={handleInput}
			onBlur={handleBlur}
			onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); ref.current?.blur(); } }}
			onPaste={e => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text').replace(/[\r\n]/g, ' ').trim()); }}
			style={{
				fontFamily: "'SF Mono','Cascadia Code','Fira Code',monospace",
				fontSize: 9, color: C.text, background: 'transparent',
				border: '1px solid transparent', borderRadius: 3,
				padding: '0 2px', outline: 'none', cursor: 'text',
				display: 'inline-block', minWidth: 12, whiteSpace: 'nowrap',
			}}
			onMouseEnter={e => { e.currentTarget.style.borderColor = 'rgba(212,168,67,.2)'; }}
			onMouseLeave={e => { if (document.activeElement !== e.currentTarget) e.currentTarget.style.borderColor = 'transparent'; }}
			onFocus={e => { e.currentTarget.style.borderColor = C.accent; e.currentTarget.style.background = 'rgba(212,168,67,.08)'; }}
		>
			{value}
		</span>
	);
}
