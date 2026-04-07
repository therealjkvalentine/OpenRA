import { useState, useEffect, useMemo } from 'react';
import { useModStore } from '../../stores/modStore';
import { useBalanceStore } from '../../stores/balanceStore';
import type { ActorEntry, SequenceImage } from '../../lib/mod/types';
import { TraitEditor } from './TraitEditor';
import type { BalanceProperty } from '../../lib/balance/balance-types';
import { BalanceInline } from './BalanceInline';
import { BalancePanel } from './BalancePanel';

// RA-specific value enums
const ARMOR_TYPES = ['None', 'Light', 'Heavy', 'Wood', 'Concrete'];
const RA_WEAPONS = [
	'120mm', 'Colt45', 'M1Carbine', 'M60mg', 'ChainGun', 'Dragon', 'Flamer',
	'Grenade', 'Heal', 'MammothTusk', 'Maverick', 'Nike', 'Pistol',
	'RedEye', 'SCUD', 'Stinger', 'StingerAA', 'TeslaZap', 'TTankZap',
	'TorpTube', 'TurretGun', 'V2Explode', 'Vulcan', 'ZSU-23', 'DepthCharge',
	'DogJaw', 'HellfireAA', 'HellfireAG', 'SubMissile', 'SubMissileAA',
	'FLAK-23-AA', 'FLAK-23-AG', 'PortaTesla', 'ParaBomb',
];

// Rich tooltips with engine details, value ranges, and gameplay impact
const TIPS: Record<string, string> = {
	id: 'Internal actor identifier. Used in rules YAML, map scripts, and prerequisites. Must be unique. Convention: uppercase abbreviation (1TNK, V2RL, HPAD).',
	name: 'Display name shown to players in build menus and tooltips. Defined in fluent localization files (mods/ra/fluent/rules.ftl) as e.g. "actor-1tnk.name = Light Tank".',
	faction: 'Which faction(s) can build this unit. Determined by prerequisites like ~vehicles.allies or ~vehicles.soviet in the Buildable trait. "Shared" means no faction restriction.',
	queue: 'Production queue type. Must match a ClassicProductionQueue trait on the player actor. RA queues: Vehicle, Infantry, Ship, Aircraft, Building, Defense.',
	cost: 'Credits required to build. Also determines build time: BuildTime = Cost / ProductionSpeed. RA vehicles range $500-$2000. Setting to 0 makes the unit free but still requires prerequisites.',
	buildOrder: 'Position in the build sidebar. Lower numbers appear first (leftmost/topmost). RA ranges: 10 (early units) to 320+ (late-game). Units with the same value appear in rules-file order.',
	health: 'Total hit points (HP). The unit is destroyed when HP reaches 0. Damage is reduced by armor type. RA vehicles: 10000 (Ranger) to 90000 (Mammoth). RA structures: 8000-200000.',
	armor: 'Armor class that determines damage multipliers. Each weapon warhead has a "Versus:" table mapping armor types to percentages. e.g. AP rounds do 100% to None, 60% to Light, 40% to Heavy.',
	speed: 'Movement speed in internal units per tick. Higher = faster. RA range: 28 (MCV) to 164 (fastest). For reference: Ranger=99, Medium Tank=71, Mammoth=43. 0 = immobile.',
	weapon: 'Primary weapon ID. References a weapon definition in weapons.yaml which specifies damage, range, rate of fire, projectile type, and warhead. Some units have @PRIMARY and @SECONDARY armaments.',
	sight: 'Vision/reveal range in world distance units (format: XcY where X is cells, Y is subcells). Determines how far the unit reveals fog of war. Typical: 5c0 (infantry) to 8c0 (scout).',
	turnSpeed: 'Body rotation speed in angle units per tick. Higher = faster turning. RA default: 20 (from ^Vehicle template). Heavy tanks: 8-12, light vehicles: 28-40. Separate from turret turn speed.',
	turretTurnSpeed: 'Turret rotation speed, separate from body turn speed. Allows the turret to track targets independently. RA range: 5 (slow turrets) to 28 (fast). Units without turrets (e.g. rocket launchers) don\'t have this.',
	weaponSecondary: 'Secondary weapon ID (Armament@SECONDARY). Some units have dual weapons - e.g. Mammoth Tank has 120mm cannon + MammothTusk missiles.',
	imageId: 'Sequence image ID used to look up sprite animations in sequences/*.yaml files. Convention: lowercase actor ID. The engine loads [imageId].shp and related files.',
	bodyFile: 'SHP sprite file containing the unit\'s in-game appearance. Contains directional frames (facings) and animation frames. Located in bits/ directory or extracted from content .mix archives.',
	iconFile: 'SHP sprite file for the production sidebar icon. Usually [imageId]icon.shp. Typically a single frame rendered with the "chrome" palette, not the player palette.',
	facings: 'Number of directional sprite variants. 8 = 45-degree increments (infantry), 16 = 22.5-degree, 32 = 11.25-degree (vehicles). The sprite file contains this many rotations per animation frame.',
};

type Tab = 'properties' | 'sequences' | 'balance' | 'traits';

export function PropertyInspector() {
	const { selectedActor, sequenceImages, index, editedActorIds } = useModStore();
	const runAnalysis = useBalanceStore(s => s.runAnalysis);
	const balanceWarnings = useBalanceStore(s => s.warnings);
	const dismissedIds = useBalanceStore(s => s.dismissedIds);
	const [tab, setTab] = useState<Tab>('properties');

	// Run balance analysis when mod index or edited actors change
	useEffect(() => {
		if (index?.allActors) {
			runAnalysis(index.allActors, editedActorIds);
		}
	}, [index, editedActorIds, runAnalysis]);

	// Must be before the early return to maintain hook order
	const counts = useMemo(() => {
		const dismissed = new Set(dismissedIds);
		const active = balanceWarnings.filter(w => !dismissed.has(w.id));
		return {
			critical: active.filter(w => w.severity === 'critical').length,
			warning: active.filter(w => w.severity === 'warning').length,
			info: active.filter(w => w.severity === 'info').length,
		};
	}, [balanceWarnings, dismissedIds]);

	if (!selectedActor) return <div style={st.placeholder}>Select a unit to inspect</div>;
	const seqImage = sequenceImages.get(selectedActor.sequenceImageId);
	const totalActive = counts.critical + counts.warning + counts.info;

	return (
		<div style={st.container}>
			<div style={st.tabs}>
				{(['properties', 'sequences', 'balance', 'traits'] as Tab[]).map(t => (
					<div key={t} style={{ ...st.tab, ...(tab === t ? st.tabActive : {}) }} onClick={() => setTab(t)}>
						{t.charAt(0).toUpperCase() + t.slice(1)}
						{t === 'balance' && totalActive > 0 && (
							<span style={{
								marginLeft: 4, fontSize: 9, fontWeight: 700,
								padding: '0 4px', borderRadius: 6, lineHeight: '14px',
								background: counts.critical > 0 ? '#f38b8b33' : counts.warning > 0 ? '#d4a84333' : '#7aa2f733',
								color: counts.critical > 0 ? '#f38b8b' : counts.warning > 0 ? '#d4a843' : '#7aa2f7',
							}}>
								{totalActive}
							</span>
						)}
					</div>
				))}
			</div>
			{tab === 'properties' && <PropertiesTab actor={selectedActor} onSwitchToBalance={() => setTab('balance')} />}
			{tab === 'sequences' && <SequencesTab seqImage={seqImage ?? null} />}
			{tab === 'balance' && <BalancePanel actorId={selectedActor.id} onSwitchToProperties={() => setTab('properties')} />}
			{tab === 'traits' && <TraitEditor actor={selectedActor} />}
		</div>
	);
}

function PropertiesTab({ actor, onSwitchToBalance }: { actor: ActorEntry; onSwitchToBalance?: () => void }) {
	const [showYaml, setShowYaml] = useState(false);
	const update = useModStore(s => s.updateActorProperty);
	const onChange = (key: import('../../stores/modStore').EditableActorKey) => (val: string) => update(actor.id, key, val);
	const bi = (prop: BalanceProperty) => <BalanceInline actorId={actor.id} property={prop} onNavigate={onSwitchToBalance} />;
	return (
		<>
			<Section title="Identity">
				<Row label="ID" value={actor.id} tip={TIPS.id} />
				<Row label="Name" value={actor.displayName} tip={TIPS.name} />
				<Row label="Faction" value={actor.faction ?? 'Shared'} tip={TIPS.faction} />
				<Row label="Queue" value={actor.queue ?? 'N/A'} tip={TIPS.queue} />
			</Section>

			<Section title="Economics">
				<EditRow label="Cost" value={actor.cost !== null ? String(actor.cost) : ''} tip={TIPS.cost} prefix="$" leading={bi('cost')} onChange={onChange('cost')} />
				<EditRow label="Build Order" value={String(actor.buildPaletteOrder)} tip={TIPS.buildOrder} onChange={onChange('buildPaletteOrder')} />
			</Section>

			<Section title="Combat">
				<EditRow label="Health" value={actor.health !== null ? String(actor.health) : ''} tip={TIPS.health} suffix="HP" leading={bi('health')} onChange={onChange('health')} />
				<SelectRow label="Armor" value={actor.armorType ?? 'None'} options={ARMOR_TYPES} tip={TIPS.armor} leading={bi('armor')} onChange={onChange('armorType')} />
				<EditRow label="Speed" value={actor.speed !== null ? String(actor.speed) : ''} tip={TIPS.speed} leading={bi('speed')} onChange={onChange('speed')} />
				<SelectRow label="Weapon" value={actor.weapon ?? 'None'} options={['None', ...RA_WEAPONS]} tip={TIPS.weapon} leading={bi('weapon')} onChange={onChange('weapon')} />
				{actor.weaponSecondary && <Row label="Weapon 2" value={actor.weaponSecondary} tip={TIPS.weaponSecondary} />}
				<EditRow label="Sight" value={actor.sight ?? '-'} tip={TIPS.sight} leading={bi('sight')} onChange={onChange('sight')} />
				<EditRow label="Turn Spd" value={actor.turnSpeed !== null ? String(actor.turnSpeed) : '20'} tip={TIPS.turnSpeed} placeholder="20 (inherited)" onChange={onChange('turnSpeed')} />
				{actor.turretTurnSpeed !== null && <EditRow label="Turret Spd" value={String(actor.turretTurnSpeed)} tip={TIPS.turretTurnSpeed} onChange={onChange('turretTurnSpeed')} />}
			</Section>

			<Section title="Graphics">
				<Row label="Image ID" value={actor.sequenceImageId} tip={TIPS.imageId} />
				<Row label="Body File" value={actor.bodyFilename ?? 'N/A'} tip={TIPS.bodyFile} />
				<Row label="Icon File" value={actor.iconFilename ?? 'N/A'} tip={TIPS.iconFile} />
				<Row label="Facings" value={String(actor.facings)} tip={TIPS.facings} />
			</Section>

			{actor.inheritsFrom.length > 0 && (
				<Section title="Inherits">
					{actor.inheritsFrom.map((t: string, i: number) => (
						<div key={i} style={{ fontSize: 10, color: '#a89880', padding: '2px 0', borderBottom: '1px solid #301818', fontFamily: 'monospace' }}>{t}</div>
					))}
				</Section>
			)}

			<div style={st.yamlSection}>
				<div style={st.yamlToggle} onClick={() => setShowYaml(!showYaml)}>
					<span>{showYaml ? '\u25BC' : '\u25B6'}</span> Raw YAML
				</div>
				{showYaml && (
					<pre style={st.yamlPre}>
						{`${actor.id}:\n`}
						{actor.inheritsFrom.map(t => `\tInherits: ${t}\n`).join('')}
						{actor.queue ? `\tBuildable:\n\t\tQueue: ${actor.queue}\n\t\tBuildPaletteOrder: ${actor.buildPaletteOrder}\n` : ''}
						{actor.cost !== null ? `\tValued:\n\t\tCost: ${actor.cost}\n` : ''}
						{actor.health !== null ? `\tHealth:\n\t\tHP: ${actor.health}\n` : ''}
						{actor.armorType ? `\tArmor:\n\t\tType: ${actor.armorType}\n` : ''}
						{actor.speed !== null ? `\tMobile:\n\t\tSpeed: ${actor.speed}\n` : ''}
						{actor.weapon ? `\tArmament:\n\t\tWeapon: ${actor.weapon}\n` : ''}
					</pre>
				)}
			</div>
		</>
	);
}

function SequencesTab({ seqImage }: { seqImage: SequenceImage | null }) {
	if (!seqImage) return <div style={st.placeholder}>No sequence data found</div>;
	return (
		<div>
			<div style={{ fontSize: 10, color: '#6c7086', marginBottom: 6 }}>
				Image: {seqImage.id} ({seqImage.sequences.length} sequences)
			</div>
			<table style={{ width: '100%', fontSize: 10, borderCollapse: 'collapse' }}>
				<thead><tr>
					<th style={st.th}>Name</th><th style={st.th}>File</th><th style={st.th}>Facings</th><th style={st.th}>Start</th>
				</tr></thead>
				<tbody>
					{seqImage.sequences.map((seq: { name: string; filename: string | null; facings: number; start: number }) => (
						<tr key={seq.name}>
							<td style={{ ...st.td, color: seq.name === 'icon' ? '#a6e3a1' : '#cdd6f4' }}>{seq.name}</td>
							<td style={{ ...st.td, fontSize: 9 }}>{seq.filename ?? '-'}</td>
							<td style={st.td}>{seq.facings}</td>
							<td style={st.td}>{seq.start}</td>
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
	return (
		<div style={st.section}>
			<div style={st.sectionTitle}>{title}</div>
			{children}
		</div>
	);
}

function InfoIcon({ tip }: { tip: string }) {
	const [show, setShow] = useState(false);
	return (
		<span style={{ position: 'relative', display: 'inline-flex' }}
			onMouseEnter={() => setShow(true)} onMouseLeave={() => setShow(false)}>
			<span style={st.infoBtn}>i</span>
			{show && (
				<div style={{
					position: 'absolute', bottom: '100%', left: -8, marginBottom: 6, zIndex: 200,
					background: '#353930', border: '1px solid #4a4e42', borderRadius: 4,
					padding: '8px 10px', fontSize: 10, color: '#c8c4b8', lineHeight: 1.5,
					width: 220, boxShadow: '0 4px 16px rgba(0,0,0,0.4)',
					pointerEvents: 'none',
				}}>{tip}</div>
			)}
		</span>
	);
}

function Row({ label, value, tip, trailing }: { label: string; value: string; tip?: string; trailing?: React.ReactNode }) {
	return (
		<div style={{ display: 'flex', flexDirection: 'column' }}>
			<div style={st.row}>
				<span style={st.label}>{label}{tip && <InfoIcon tip={tip} />}</span>
				<span style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
					<span style={st.value as React.CSSProperties}>{value}</span>
					{trailing}
				</span>
			</div>
		</div>
	);
}

function EditRow({ label, value, tip, prefix, suffix, leading, placeholder, onChange }: {
	label: string; value: string; tip?: string; prefix?: string; suffix?: string; leading?: React.ReactNode; placeholder?: string;
	onChange?: (val: string) => void;
}) {
	return (
		<div style={{ display: 'flex', flexDirection: 'column' }}>
			<div style={st.row}>
				<span style={st.label}>{label}{tip && <InfoIcon tip={tip} />}</span>
				<div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
					{leading}
					{prefix && <span style={{ color: '#585b70', fontSize: 10 }}>{prefix}</span>}
					<input
						style={st.editInput as React.CSSProperties}
						value={value}
						placeholder={placeholder}
						onChange={e => onChange?.(e.target.value)}
					/>
					{suffix && <span style={{ color: '#585b70', fontSize: 10 }}>{suffix}</span>}
				</div>
			</div>
		</div>
	);
}

function SelectRow({ label, value, options, tip, leading, onChange }: {
	label: string; value: string; options: string[]; tip?: string; leading?: React.ReactNode;
	onChange?: (val: string) => void;
}) {
	return (
		<div style={{ display: 'flex', flexDirection: 'column' }}>
			<div style={st.row}>
				<span style={st.label}>{label}{tip && <InfoIcon tip={tip} />}</span>
				<div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
					{leading}
					<select style={st.selectInput as React.CSSProperties} value={value} onChange={e => onChange?.(e.target.value)}>
						{options.map(o => <option key={o} value={o}>{o}</option>)}
					</select>
				</div>
			</div>
		</div>
	);
}

const st = {
	container: { padding: '8px 10px', overflow: 'auto', height: '100%' },
	placeholder: { color: '#8a7e6b', fontSize: 12, padding: 16 },
	tabs: { display: 'flex', borderBottom: '1px solid #4a2828', marginBottom: 8 },
	tab: { padding: '5px 7px', fontSize: 10, cursor: 'pointer', color: '#8a7e6b', borderBottom: '2px solid transparent', userSelect: 'none' as const },
	tabActive: { color: '#d4a843', borderBottom: '2px solid #d4a843' },
	section: { marginBottom: 12 },
	sectionTitle: { fontSize: 10, fontWeight: 700, color: '#d4a843', textTransform: 'uppercase' as const, marginBottom: 4, letterSpacing: '0.5px' },
	row: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '3px 0', fontSize: 11, borderBottom: '1px solid #301818', gap: 6 },
	label: { color: '#a89880', flexShrink: 0, display: 'flex', alignItems: 'center', gap: 3, fontSize: 11 },
	value: { color: '#e8dcc8', textAlign: 'right' as const, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis' as const, whiteSpace: 'nowrap' as const, fontSize: 11 },
	editInput: { background: '#3a2020', border: '1px solid #5a3838', borderRadius: 3, color: '#e8dcc8', fontSize: 11, padding: '1px 5px', textAlign: 'right' as const, width: 60, outline: 'none' },
	selectInput: { background: '#3a2020', border: '1px solid #5a3838', borderRadius: 3, color: '#e8dcc8', fontSize: 10, padding: '1px 3px', outline: 'none' },
	infoBtn: {
		width: 13, height: 13, borderRadius: '50%', border: '1px solid #6b5a48', background: 'none',
		color: '#6b5a48', fontSize: 8, cursor: 'pointer', display: 'inline-flex',
		alignItems: 'center', justifyContent: 'center', flexShrink: 0, fontStyle: 'italic' as const,
		fontFamily: 'Georgia, serif',
	},
	yamlSection: { marginTop: 12, borderTop: '1px solid #4a2828', paddingTop: 6 },
	yamlToggle: { fontSize: 11, color: '#8a7e6b', cursor: 'pointer', userSelect: 'none' as const, display: 'flex', alignItems: 'center', gap: 4 },
	yamlPre: { background: '#1a1210', padding: 6, borderRadius: 4, fontSize: 10, lineHeight: 1.5, overflow: 'auto', maxHeight: 200, color: '#e8dcc8', fontFamily: 'monospace', whiteSpace: 'pre' as const, border: '1px solid #4a2828', marginTop: 6 },
	th: { textAlign: 'left' as const, color: '#a89880', padding: '3px 4px', borderBottom: '1px solid #4a2828', fontWeight: 600 },
	td: { padding: '3px 4px', borderBottom: '1px solid #301818', color: '#e8dcc8' },
};
