import { useState } from 'react';
import { useModStore } from '../../stores/modStore';
import type { ActorEntry, SequenceImage } from '../../lib/mod/types';

const TOOLTIPS: Record<string, string> = {
	id: 'Internal actor identifier used in rules YAML. Must be unique across the mod.',
	name: 'Display name shown in-game (resolved from fluent localization).',
	faction: 'Which faction can build this unit. Detected from prerequisite rules.',
	queue: 'Production queue this unit is built from (Vehicle, Infantry, Building, etc).',
	cost: 'Credits to build. Also determines build time: higher cost = longer build.',
	buildOrder: 'Position in the build sidebar. Lower = appears first. e.g. 120 = early, 230 = late.',
	imageId: 'Sequence image name for sprite lookup. Usually the lowercase actor ID.',
	bodyFile: 'SHP sprite file with the unit\'s in-game appearance and directional frames.',
	iconFile: 'SHP sprite file for the build sidebar icon.',
	facings: 'Directional sprites. 8 = infantry, 32 = vehicles. More = smoother rotation.',
	hasIcon: 'Whether a dedicated icon sprite exists for the build sidebar.',
	health: 'Hit points. Unit is destroyed when HP reaches 0.',
	armor: 'Armor class. Determines damage multipliers from different weapon warheads.',
	speed: 'Movement speed in internal units. Higher = faster.',
	weapon: 'Primary weapon ID. References a weapon definition in weapons.yaml.',
	sight: 'Vision range. How far the unit reveals fog of war.',
	turnSpeed: 'How fast the unit rotates. Higher = faster turning.',
};

const s = {
	container: { padding: '8px 10px', overflow: 'auto', height: '100%' },
	placeholder: { color: '#6c7086', fontSize: 12, padding: 16 },
	tabs: { display: 'flex', borderBottom: '1px solid #313244', marginBottom: 8 },
	tab: { padding: '5px 10px', fontSize: 11, cursor: 'pointer', color: '#6c7086', borderBottom: '2px solid transparent', userSelect: 'none' as const },
	tabActive: { color: '#cba6f7', borderBottom: '2px solid #cba6f7' },
	section: { marginBottom: 12 },
	sectionTitle: { fontSize: 10, fontWeight: 700, color: '#a6adc8', textTransform: 'uppercase' as const, marginBottom: 4, letterSpacing: '0.5px' },
	row: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '3px 0', fontSize: 11, borderBottom: '1px solid #1e1e2e' },
	label: { color: '#7f849c', minWidth: 70, display: 'flex', alignItems: 'center', gap: 4 },
	value: { color: '#cdd6f4', textAlign: 'right' as const, maxWidth: '55%', wordBreak: 'break-all' as const, fontSize: 11 },
	editInput: { background: '#313244', border: '1px solid #45475a', borderRadius: 3, color: '#cdd6f4', fontSize: 11, padding: '1px 5px', textAlign: 'right' as const, width: 70, outline: 'none' },
	infoBtn: {
		width: 14, height: 14, borderRadius: '50%', border: '1px solid #45475a', background: 'none',
		color: '#585b70', fontSize: 9, cursor: 'pointer', display: 'inline-flex',
		alignItems: 'center', justifyContent: 'center', flexShrink: 0, fontStyle: 'italic' as const,
	},
	infoBubble: {
		background: '#313244', border: '1px solid #45475a', borderRadius: 4, padding: '6px 8px',
		fontSize: 10, color: '#a6adc8', lineHeight: 1.4, marginTop: 4, marginBottom: 4,
	},
	yamlSection: { marginTop: 12, borderTop: '1px solid #313244', paddingTop: 6 },
	yamlToggle: { fontSize: 11, color: '#6c7086', cursor: 'pointer', userSelect: 'none' as const, display: 'flex', alignItems: 'center', gap: 4 },
	yamlPre: { background: '#11111b', padding: 6, borderRadius: 4, fontSize: 10, lineHeight: 1.5, overflow: 'auto', maxHeight: 200, color: '#cdd6f4', fontFamily: 'monospace', whiteSpace: 'pre' as const, border: '1px solid #313244', marginTop: 6 },
	seqTable: { width: '100%', fontSize: 10, borderCollapse: 'collapse' as const },
	seqTh: { textAlign: 'left' as const, color: '#7f849c', padding: '3px 4px', borderBottom: '1px solid #313244', fontWeight: 600 },
	seqTd: { padding: '3px 4px', borderBottom: '1px solid #1e1e2e', color: '#cdd6f4' },
};

type Tab = 'properties' | 'sequences';

export function PropertyInspector() {
	const { selectedActor, sequenceImages } = useModStore();
	const [tab, setTab] = useState<Tab>('properties');

	if (!selectedActor) return <div style={s.placeholder}>Select a unit to inspect</div>;

	const seqImage = sequenceImages.get(selectedActor.sequenceImageId);
	return (
		<div style={s.container}>
			<div style={s.tabs}>
				{(['properties', 'sequences'] as Tab[]).map(t => (
					<div key={t} style={{ ...s.tab, ...(tab === t ? s.tabActive : {}) }} onClick={() => setTab(t)}>
						{t.charAt(0).toUpperCase() + t.slice(1)}
					</div>
				))}
			</div>
			{tab === 'properties' && <PropertiesTab actor={selectedActor} />}
			{tab === 'sequences' && <SequencesTab seqImage={seqImage ?? null} />}
		</div>
	);
}

function PropertiesTab({ actor }: { actor: ActorEntry }) {
	const [showYaml, setShowYaml] = useState(false);
	return (
		<>
			<div style={s.section}>
				<div style={s.sectionTitle}>Identity</div>
				<Row label="ID" value={actor.id} tip={TOOLTIPS.id} />
				<Row label="Name" value={actor.displayName} tip={TOOLTIPS.name} />
				<Row label="Faction" value={actor.faction ?? 'Shared'} tip={TOOLTIPS.faction} />
				<Row label="Queue" value={actor.queue ?? 'N/A'} tip={TOOLTIPS.queue} />
			</div>

			<div style={s.section}>
				<div style={s.sectionTitle}>Economics</div>
				<EditRow label="Cost" value={actor.cost !== null ? String(actor.cost) : ''} tip={TOOLTIPS.cost} prefix="$" />
				<EditRow label="Build Order" value={String(actor.buildPaletteOrder)} tip={TOOLTIPS.buildOrder} />
			</div>

			<div style={s.section}>
				<div style={s.sectionTitle}>Combat</div>
				<EditRow label="Health" value={actor.health !== null ? String(actor.health) : 'N/A'} tip={TOOLTIPS.health} />
				<Row label="Armor" value={actor.armorType ?? 'N/A'} tip={TOOLTIPS.armor} />
				<EditRow label="Speed" value={actor.speed !== null ? String(actor.speed) : 'N/A'} tip={TOOLTIPS.speed} />
				<Row label="Weapon" value={actor.weapon ?? 'None'} tip={TOOLTIPS.weapon} />
				<Row label="Sight" value={actor.sight ?? 'N/A'} tip={TOOLTIPS.sight} />
				<EditRow label="Turn Speed" value={actor.turnSpeed !== null ? String(actor.turnSpeed) : 'N/A'} tip={TOOLTIPS.turnSpeed} />
			</div>

			<div style={s.section}>
				<div style={s.sectionTitle}>Graphics</div>
				<Row label="Image ID" value={actor.sequenceImageId} tip={TOOLTIPS.imageId} />
				<Row label="Body File" value={actor.bodyFilename ?? 'N/A'} tip={TOOLTIPS.bodyFile} />
				<Row label="Icon File" value={actor.iconFilename ?? 'N/A'} tip={TOOLTIPS.iconFile} />
				<EditRow label="Facings" value={String(actor.facings)} tip={TOOLTIPS.facings} />
			</div>

			{actor.inheritsFrom.length > 0 && (
				<div style={s.section}>
					<div style={s.sectionTitle}>Inherits</div>
					{actor.inheritsFrom.map((t: string, i: number) => <Row key={i} label={`[${i}]`} value={t} />)}
				</div>
			)}

			<div style={s.yamlSection}>
				<div style={s.yamlToggle} onClick={() => setShowYaml(!showYaml)}>
					<span>{showYaml ? '\u25BC' : '\u25B6'}</span> Raw YAML
				</div>
				{showYaml && (
					<pre style={s.yamlPre}>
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
	if (!seqImage) return <div style={s.placeholder}>No sequence data found</div>;
	return (
		<div>
			<div style={{ fontSize: 10, color: '#6c7086', marginBottom: 6 }}>
				Image: {seqImage.id} ({seqImage.sequences.length} sequences)
			</div>
			<table style={s.seqTable}>
				<thead>
					<tr>
						<th style={s.seqTh}>Name</th>
						<th style={s.seqTh}>File</th>
						<th style={s.seqTh}>Facings</th>
						<th style={s.seqTh}>Start</th>
					</tr>
				</thead>
				<tbody>
					{seqImage.sequences.map((seq: { name: string; filename: string | null; facings: number; start: number }) => (
						<tr key={seq.name}>
							<td style={{ ...s.seqTd, color: seq.name === 'icon' ? '#a6e3a1' : '#cdd6f4' }}>{seq.name}</td>
							<td style={{ ...s.seqTd, fontSize: 9 }}>{seq.filename ?? '-'}</td>
							<td style={s.seqTd}>{seq.facings}</td>
							<td style={s.seqTd}>{seq.start}</td>
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}

function Row({ label, value, tip }: { label: string; value: string; tip?: string }) {
	const [showTip, setShowTip] = useState(false);
	return (
		<>
			<div style={s.row}>
				<span style={s.label}>
					{label}
					{tip && <button style={s.infoBtn} onClick={() => setShowTip(!showTip)}>i</button>}
				</span>
				<span style={s.value as React.CSSProperties}>{value}</span>
			</div>
			{showTip && tip && <div style={s.infoBubble}>{tip}</div>}
		</>
	);
}

function EditRow({ label, value, tip, prefix }: { label: string; value: string; tip?: string; prefix?: string }) {
	const [showTip, setShowTip] = useState(false);
	return (
		<>
			<div style={s.row}>
				<span style={s.label}>
					{label}
					{tip && <button style={s.infoBtn} onClick={() => setShowTip(!showTip)}>i</button>}
				</span>
				<div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
					{prefix && <span style={{ color: '#585b70', fontSize: 10 }}>{prefix}</span>}
					<input style={s.editInput as React.CSSProperties} defaultValue={value} />
				</div>
			</div>
			{showTip && tip && <div style={s.infoBubble}>{tip}</div>}
		</>
	);
}
