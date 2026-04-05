import { useState } from 'react';
import { useModStore } from '../../stores/modStore';
import type { ActorEntry, SequenceImage } from '../../lib/mod/types';

const TOOLTIPS: Record<string, string> = {
	id: 'Internal actor identifier used in rules YAML. Must be unique across the mod.',
	name: 'Display name shown in-game (from fluent localization files).',
	faction: 'Which faction can build this unit. Detected from prerequisite rules.',
	queue: 'Production queue this unit is built from (Vehicle, Infantry, Building, etc).',
	cost: 'Credits required to build this unit. Affects build time proportionally.',
	buildOrder: 'Position in the build sidebar. Lower numbers appear first. Determines the order players see available units.',
	imageId: 'Sequence image name used to look up sprite animations. Usually the lowercase actor ID.',
	bodyFile: 'SHP sprite file containing the unit\'s in-game appearance and directional frames.',
	iconFile: 'SHP sprite file containing the build sidebar icon shown in the production menu.',
	facings: 'Number of directional sprites (8 = infantry, 32 = vehicles). More facings = smoother rotation.',
	hasIcon: 'Whether a dedicated icon sprite exists for the build sidebar.',
};

const styles = {
	container: { padding: 12, overflow: 'auto', height: '100%' },
	placeholder: { color: '#6c7086', fontSize: 12, padding: 16 },
	tabs: {
		display: 'flex',
		borderBottom: '1px solid #313244',
		marginBottom: 12,
	},
	tab: {
		padding: '6px 12px',
		fontSize: 12,
		cursor: 'pointer',
		color: '#6c7086',
		borderBottom: '2px solid transparent',
		userSelect: 'none' as const,
	},
	tabActive: {
		color: '#cba6f7',
		borderBottom: '2px solid #cba6f7',
	},
	section: { marginBottom: 16 },
	sectionTitle: {
		fontSize: 11,
		fontWeight: 700,
		color: '#a6adc8',
		textTransform: 'uppercase' as const,
		marginBottom: 6,
		letterSpacing: '0.5px',
	},
	row: {
		display: 'flex',
		justifyContent: 'space-between',
		alignItems: 'center',
		padding: '4px 0',
		fontSize: 12,
		borderBottom: '1px solid #1e1e2e',
	},
	label: {
		color: '#7f849c',
		minWidth: 80,
		cursor: 'help',
		borderBottom: '1px dotted #45475a',
	},
	value: {
		color: '#cdd6f4',
		textAlign: 'right' as const,
		maxWidth: '60%',
		wordBreak: 'break-all' as const,
	},
	editInput: {
		background: '#313244',
		border: '1px solid #45475a',
		borderRadius: 3,
		color: '#cdd6f4',
		fontSize: 12,
		padding: '2px 6px',
		textAlign: 'right' as const,
		width: 90,
		outline: 'none',
	},
	yamlSection: {
		marginTop: 16,
		borderTop: '1px solid #313244',
		paddingTop: 8,
	},
	yamlToggle: {
		fontSize: 11,
		color: '#6c7086',
		cursor: 'pointer',
		userSelect: 'none' as const,
		display: 'flex',
		alignItems: 'center',
		gap: 4,
	},
	yamlPre: {
		background: '#11111b',
		padding: 8,
		borderRadius: 4,
		fontSize: 11,
		lineHeight: 1.6,
		overflow: 'auto',
		maxHeight: 300,
		color: '#cdd6f4',
		fontFamily: 'monospace',
		whiteSpace: 'pre' as const,
		border: '1px solid #313244',
		marginTop: 8,
	},
	seqTable: {
		width: '100%',
		fontSize: 11,
		borderCollapse: 'collapse' as const,
	},
	seqTh: {
		textAlign: 'left' as const,
		color: '#7f849c',
		padding: '4px 6px',
		borderBottom: '1px solid #313244',
		fontWeight: 600,
	},
	seqTd: {
		padding: '4px 6px',
		borderBottom: '1px solid #1e1e2e',
		color: '#cdd6f4',
	},
};

type Tab = 'properties' | 'sequences';

export function PropertyInspector() {
	const { selectedActor, sequenceImages } = useModStore();
	const [tab, setTab] = useState<Tab>('properties');

	if (!selectedActor) {
		return <div style={styles.placeholder}>Select a unit to inspect</div>;
	}

	const seqImage = sequenceImages.get(selectedActor.sequenceImageId);

	return (
		<div style={styles.container}>
			<div style={styles.tabs}>
				{(['properties', 'sequences'] as Tab[]).map(t => (
					<div
						key={t}
						style={{ ...styles.tab, ...(tab === t ? styles.tabActive : {}) }}
						onClick={() => setTab(t)}
					>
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
			<div style={styles.section}>
				<div style={styles.sectionTitle}>Identity</div>
				<Row label="ID" value={actor.id} tooltip={TOOLTIPS.id} />
				<Row label="Name" value={actor.displayName} tooltip={TOOLTIPS.name} />
				<Row label="Faction" value={actor.faction ?? 'Shared'} tooltip={TOOLTIPS.faction} />
				<Row label="Queue" value={actor.queue ?? 'N/A'} tooltip={TOOLTIPS.queue} />
			</div>

			<div style={styles.section}>
				<div style={styles.sectionTitle}>Economics</div>
				<EditableRow label="Cost" value={actor.cost !== null ? String(actor.cost) : ''} tooltip={TOOLTIPS.cost} prefix="$" />
				<EditableRow label="Build Order" value={String(actor.buildPaletteOrder)} tooltip={TOOLTIPS.buildOrder} />
			</div>

			<div style={styles.section}>
				<div style={styles.sectionTitle}>Graphics</div>
				<Row label="Image ID" value={actor.sequenceImageId} tooltip={TOOLTIPS.imageId} />
				<Row label="Body File" value={actor.bodyFilename ?? 'N/A'} tooltip={TOOLTIPS.bodyFile} />
				<Row label="Icon File" value={actor.iconFilename ?? 'N/A'} tooltip={TOOLTIPS.iconFile} />
				<EditableRow label="Facings" value={String(actor.facings)} tooltip={TOOLTIPS.facings} />
				<Row label="Has Icon" value={actor.hasIcon ? 'Yes' : 'No'} tooltip={TOOLTIPS.hasIcon} />
			</div>

			{actor.inheritsFrom.length > 0 && (
				<div style={styles.section}>
					<div style={styles.sectionTitle}>Inherits From</div>
					{actor.inheritsFrom.map((template: string, idx: number) => (
						<Row key={idx} label={`[${idx}]`} value={template} tooltip="Parent template this unit inherits traits from." />
					))}
				</div>
			)}

			<div style={styles.yamlSection}>
				<div style={styles.yamlToggle} onClick={() => setShowYaml(!showYaml)}>
					<span>{showYaml ? '\u25BC' : '\u25B6'}</span>
					Raw YAML
				</div>
				{showYaml && (
					<pre style={styles.yamlPre}>
						{`${actor.id}:\n`}
						{actor.inheritsFrom.map(t => `\tInherits: ${t}\n`).join('')}
						{actor.queue ? `\tBuildable:\n\t\tQueue: ${actor.queue}\n\t\tBuildPaletteOrder: ${actor.buildPaletteOrder}\n` : ''}
						{actor.cost !== null ? `\tValued:\n\t\tCost: ${actor.cost}\n` : ''}
					</pre>
				)}
			</div>
		</>
	);
}

function SequencesTab({ seqImage }: { seqImage: SequenceImage | null }) {
	if (!seqImage) {
		return <div style={styles.placeholder}>No sequence data found</div>;
	}

	return (
		<div>
			<div style={{ fontSize: 11, color: '#6c7086', marginBottom: 8 }}>
				Image: {seqImage.id} ({seqImage.sequences.length} sequences)
			</div>
			<table style={styles.seqTable}>
				<thead>
					<tr>
						<th style={styles.seqTh}>Name</th>
						<th style={styles.seqTh}>File</th>
						<th style={styles.seqTh}>Facings</th>
						<th style={styles.seqTh}>Start</th>
					</tr>
				</thead>
				<tbody>
					{seqImage.sequences.map((seq: { name: string; filename: string | null; facings: number; start: number }) => (
						<tr key={seq.name}>
							<td style={{ ...styles.seqTd, color: seq.name === 'icon' ? '#a6e3a1' : '#cdd6f4' }}>
								{seq.name}
							</td>
							<td style={{ ...styles.seqTd, fontSize: 10 }}>{seq.filename ?? '-'}</td>
							<td style={styles.seqTd}>{seq.facings}</td>
							<td style={styles.seqTd}>{seq.start}</td>
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}

function Row({ label, value, tooltip }: { label: string; value: string; tooltip?: string }) {
	return (
		<div style={styles.row}>
			<span style={styles.label} title={tooltip}>{label}</span>
			<span style={styles.value as React.CSSProperties}>{value}</span>
		</div>
	);
}

function EditableRow({ label, value, tooltip, prefix }: { label: string; value: string; tooltip?: string; prefix?: string }) {
	return (
		<div style={styles.row}>
			<span style={styles.label} title={tooltip}>{label}</span>
			<div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
				{prefix && <span style={{ color: '#585b70', fontSize: 11 }}>{prefix}</span>}
				<input
					style={styles.editInput as React.CSSProperties}
					defaultValue={value}
					title={tooltip}
				/>
			</div>
		</div>
	);
}
