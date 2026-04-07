import { useState, useMemo } from 'react';
import { useBalanceStore, getWarningCounts } from '../../stores/balanceStore';
import { useModStore } from '../../stores/modStore';
import type { BalanceSeverity, BalanceWarning } from '../../lib/balance/balance-types';

const SEVERITY_COLORS: Record<BalanceSeverity, string> = {
	critical: '#f38b8b',
	warning: '#d4a843',
	info: '#7aa2f7',
};

const SEVERITY_LABELS: Record<BalanceSeverity, string> = {
	critical: 'CRITICAL',
	warning: 'WARNING',
	info: 'INFO',
};

const CATEGORY_LABELS: Record<string, string> = {
	'cost-efficiency': 'Cost Efficiency',
	'combat-triangle': 'Combat Triangle',
	'weapon-balance': 'Weapon Balance',
	'tech-tree': 'Tech Tree',
	'stat-outlier': 'Stat Outlier',
	'role-overlap': 'Role Overlap',
	'economic': 'Economic Impact',
	'faction-balance': 'Faction Balance',
	'faction-mirror': 'Faction Mirror',
	'rps-integrity': 'Counter Balance',
};

interface Props {
	actorId?: string;
	onSwitchToProperties?: () => void;
}

export function BalancePanel({ actorId, onSwitchToProperties }: Props) {
	const warnings = useBalanceStore(s => s.warnings);
	const dismissedIds = useBalanceStore(s => s.dismissedIds);
	const dismiss = useBalanceStore(s => s.dismissWarning);
	const undismiss = useBalanceStore(s => s.undismissWarning);
	const selectActor = useModStore(s => s.selectActor);

	const [severityFilter, setSeverityFilter] = useState<Set<BalanceSeverity>>(new Set(['critical', 'warning', 'info']));
	const [showDismissed, setShowDismissed] = useState(false);
	const [expandedId, setExpandedId] = useState<string | null>(null);

	const dismissed = useMemo(() => new Set(dismissedIds), [dismissedIds]);

	// Filter warnings
	let filtered = actorId
		? warnings.filter(w => w.actorId === actorId || w.actorId === '*')
		: warnings;

	filtered = filtered.filter(w => {
		if (!severityFilter.has(w.severity)) return false;
		if (!showDismissed && dismissed.has(w.id)) return false;
		return true;
	});

	const counts = getWarningCounts();
	const actorFiltered = actorId
		? warnings.filter(w => (w.actorId === actorId || w.actorId === '*') && !dismissed.has(w.id))
		: warnings.filter(w => !dismissed.has(w.id));
	const actorCounts = {
		critical: actorFiltered.filter(w => w.severity === 'critical').length,
		warning: actorFiltered.filter(w => w.severity === 'warning').length,
		info: actorFiltered.filter(w => w.severity === 'info').length,
	};

	const toggleSeverity = (sev: BalanceSeverity) => {
		const next = new Set(severityFilter);
		if (next.has(sev)) next.delete(sev); else next.add(sev);
		setSeverityFilter(next);
	};

	return (
		<div style={st.container}>
			{/* Summary */}
			<div style={st.summary}>
				<SummaryBadge severity="critical" count={actorCounts.critical} />
				<SummaryBadge severity="warning" count={actorCounts.warning} />
				<SummaryBadge severity="info" count={actorCounts.info} />
				{!actorId && (
					<span style={{ fontSize: 9, color: '#8a7e6b', marginLeft: 'auto' }}>
						All units
					</span>
				)}
			</div>

			{/* Filters */}
			<div style={st.filterRow}>
				{(['critical', 'warning', 'info'] as BalanceSeverity[]).map(sev => (
					<button
						key={sev}
						style={{
							...st.filterBtn,
							borderColor: severityFilter.has(sev) ? SEVERITY_COLORS[sev] : '#4a2828',
							color: severityFilter.has(sev) ? SEVERITY_COLORS[sev] : '#6b5a48',
							background: severityFilter.has(sev) ? `${SEVERITY_COLORS[sev]}15` : 'transparent',
						}}
						onClick={() => toggleSeverity(sev)}
					>
						{sev}
					</button>
				))}
				<button
					style={{
						...st.filterBtn,
						marginLeft: 'auto',
						borderColor: showDismissed ? '#8a7e6b' : '#4a2828',
						color: showDismissed ? '#e8dcc8' : '#6b5a48',
					}}
					onClick={() => setShowDismissed(!showDismissed)}
				>
					{showDismissed ? 'Hide' : 'Show'} dismissed
				</button>
			</div>

			{/* Warning list */}
			{filtered.length === 0 ? (
				<div style={st.empty}>
					<div style={{ fontSize: 18, marginBottom: 6 }}>&#10003;</div>
					<div style={{ color: '#6b8a6b', fontWeight: 600 }}>No balance issues detected</div>
					<div style={{ color: '#6b5a48', fontSize: 10, marginTop: 4 }}>
						{actorId ? 'This unit looks well-balanced.' : 'All units are within expected parameters.'}
					</div>
				</div>
			) : (
				<div style={st.list}>
					{filtered.map(w => (
						<WarningCard
							key={w.id}
							warning={w}
							isDismissed={dismissed.has(w.id)}
							isExpanded={expandedId === w.id}
							onToggleExpand={() => setExpandedId(expandedId === w.id ? null : w.id)}
							onDismiss={() => dismiss(w.id)}
							onUndismiss={() => undismiss(w.id)}
							onShowProperty={w.property && onSwitchToProperties ? onSwitchToProperties : undefined}
							onNavigateToActor={w.referenceActorId ? () => selectActor(w.referenceActorId!) : undefined}
						/>
					))}
				</div>
			)}

			{/* Global stats */}
			{!actorId && (
				<div style={st.globalStats}>
					<div style={{ color: '#6b5a48', fontSize: 9, textTransform: 'uppercase', marginBottom: 3 }}>
						Mod-wide Balance Summary
					</div>
					<div style={{ fontSize: 10, color: '#a89880' }}>
						{counts.critical + counts.warning + counts.info} total issues across {new Set(warnings.map(w => w.actorId)).size} actors
					</div>
					<div style={{ fontSize: 9, color: '#6b5a48', marginTop: 2 }}>
						{dismissed.size} dismissed
					</div>
				</div>
			)}
		</div>
	);
}

function SummaryBadge({ severity, count }: { severity: BalanceSeverity; count: number }) {
	const color = SEVERITY_COLORS[severity];
	return (
		<span style={{
			display: 'inline-flex', alignItems: 'center', gap: 3,
			padding: '2px 6px', borderRadius: 8, fontSize: 10, fontWeight: 600,
			background: count > 0 ? `${color}20` : '#2a1818',
			color: count > 0 ? color : '#4a2828',
			border: `1px solid ${count > 0 ? `${color}40` : '#3a2020'}`,
		}}>
			<span style={{
				width: 6, height: 6, borderRadius: '50%',
				background: count > 0 ? color : '#4a2828',
			}} />
			{count} {SEVERITY_LABELS[severity].toLowerCase()}
		</span>
	);
}

function WarningCard({ warning, isDismissed, isExpanded, onToggleExpand, onDismiss, onUndismiss, onShowProperty, onNavigateToActor }: {
	warning: BalanceWarning;
	isDismissed: boolean;
	isExpanded: boolean;
	onToggleExpand: () => void;
	onDismiss: () => void;
	onUndismiss: () => void;
	onShowProperty?: () => void;
	onNavigateToActor?: () => void;
}) {
	const color = SEVERITY_COLORS[warning.severity];

	return (
		<div style={{
			...st.card,
			borderLeftColor: color,
			opacity: isDismissed ? 0.5 : 1,
		}}>
			{/* Header */}
			<div style={st.cardHeader} onClick={onToggleExpand}>
				<span style={{
					fontSize: 8, fontWeight: 700, textTransform: 'uppercase',
					color, letterSpacing: '0.5px',
				}}>
					{SEVERITY_LABELS[warning.severity]}
				</span>
				<span style={{ fontSize: 10, color: '#a89880', marginLeft: 6 }}>
					{warning.ruleName}
				</span>
				{warning.actorId !== '*' && (
					<span style={{ fontSize: 9, color: '#6b5a48', marginLeft: 'auto' }}>
						{warning.actorId}
					</span>
				)}
				<span style={{ fontSize: 10, color: '#6b5a48', marginLeft: 6 }}>
					{isExpanded ? '\u25BC' : '\u25B6'}
				</span>
			</div>

			{/* Message */}
			<div style={{ fontSize: 10, color: '#ccc', lineHeight: 1.4, marginTop: 3 }}>
				{warning.message}
			</div>

			{/* Expanded details */}
			{isExpanded && (
				<div style={st.cardExpanded}>
					{/* Suggestion */}
					<div style={st.suggestion}>
						<span style={{ color: '#6b8a6b', fontWeight: 600, fontSize: 9 }}>SUGGESTION: </span>
						<span style={{ color: '#a89880' }}>{warning.suggestion}</span>
					</div>

					{/* Reference actor link */}
					{warning.referenceActorId && (
						<div style={{ fontSize: 9, marginTop: 4 }}>
							<span
								style={{
									color: '#d4a843', cursor: onNavigateToActor ? 'pointer' : 'default',
									textDecoration: onNavigateToActor ? 'underline' : 'none',
								}}
								onClick={e => { e.stopPropagation(); onNavigateToActor?.(); }}
							>
								Go to {warning.referenceActorId}
							</span>
						</div>
					)}

					{/* Details */}
					{warning.details && (
						<div style={{ fontSize: 9, color: '#6b5a48', marginTop: 3, fontFamily: 'monospace' }}>
							{warning.details}
						</div>
					)}

					{/* Actions */}
					<div style={st.cardActions}>
						{isDismissed ? (
							<button style={st.actionBtn} onClick={onUndismiss}>Restore</button>
						) : (
							<button style={st.actionBtn} onClick={onDismiss}>Dismiss</button>
						)}
						{onShowProperty && warning.property && (
							<button style={{ ...st.actionBtn, color }} onClick={onShowProperty}>
								Show in Properties
							</button>
						)}
					</div>
				</div>
			)}
		</div>
	);
}

const st = {
	container: { padding: '6px 0', overflow: 'auto', height: '100%' },
	summary: { display: 'flex', gap: 6, padding: '0 8px 6px', alignItems: 'center', flexWrap: 'wrap' as const },
	filterRow: { display: 'flex', gap: 4, padding: '0 8px 8px', alignItems: 'center', flexWrap: 'wrap' as const },
	filterBtn: {
		fontSize: 9, padding: '2px 6px', borderRadius: 3,
		border: '1px solid #4a2828', background: 'transparent',
		cursor: 'pointer', textTransform: 'uppercase' as const,
		fontWeight: 600, letterSpacing: '0.3px',
	},
	empty: {
		textAlign: 'center' as const, padding: '24px 16px',
		color: '#6b8a6b', fontSize: 12,
	},
	list: { display: 'flex', flexDirection: 'column' as const, gap: 4, padding: '0 6px' },
	card: {
		background: '#2a1818', borderRadius: 4,
		borderLeft: '3px solid #4a2828',
		padding: '6px 8px',
	},
	cardHeader: {
		display: 'flex', alignItems: 'center', cursor: 'pointer',
		userSelect: 'none' as const,
	},
	cardExpanded: { marginTop: 6, paddingTop: 6, borderTop: '1px solid #3a2020' },
	suggestion: { fontSize: 10, lineHeight: 1.4 },
	cardActions: { display: 'flex', gap: 6, marginTop: 6 },
	actionBtn: {
		fontSize: 9, padding: '2px 8px', borderRadius: 3,
		border: '1px solid #4a2828', background: '#3a2020',
		color: '#a89880', cursor: 'pointer',
	},
	globalStats: {
		margin: '12px 8px 0', padding: '8px', borderTop: '1px solid #4a2828',
	},
};
