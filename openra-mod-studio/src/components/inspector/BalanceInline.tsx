import { useState, useMemo, useRef, useCallback } from 'react';
import { useBalanceStore } from '../../stores/balanceStore';
import type { BalanceProperty, BalanceSeverity } from '../../lib/balance/balance-types';

const SEVERITY_COLORS: Record<BalanceSeverity, string> = {
	critical: '#f38b8b',
	warning: '#d4a843',
	info: '#7aa2f7',
};

interface Props {
	actorId: string;
	property: BalanceProperty;
	onNavigate?: () => void;
}

export function BalanceInline({ actorId, property, onNavigate }: Props) {
	const allWarnings = useBalanceStore(s => s.warnings);
	const dismissedIds = useBalanceStore(s => s.dismissedIds);
	const [hover, setHover] = useState(false);
	const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
	const dotRef = useRef<HTMLSpanElement>(null);

	const warnings = useMemo(() => {
		const dismissed = new Set(dismissedIds);
		return allWarnings.filter(w => w.actorId === actorId && w.property === property && !dismissed.has(w.id));
	}, [allWarnings, dismissedIds, actorId, property]);

	const onEnter = useCallback(() => {
		setHover(true);
		if (dotRef.current) {
			const rect = dotRef.current.getBoundingClientRect();
			setPos({
				top: rect.top - 10,
				left: Math.max(4, rect.left - 228),
			});
		}
	}, []);

	if (warnings.length === 0) return null;

	const severity = warnings.some(w => w.severity === 'critical') ? 'critical'
		: warnings.some(w => w.severity === 'warning') ? 'warning' : 'info';
	const color = SEVERITY_COLORS[severity];

	return (
		<span
			style={{ position: 'relative', display: 'inline-flex', marginLeft: 4, cursor: 'pointer' }}
			onMouseEnter={onEnter}
			onMouseLeave={() => setHover(false)}
			onClick={onNavigate}
		>
			<span ref={dotRef} style={{
				width: 8, height: 8, borderRadius: '50%', background: color,
				display: 'inline-block', flexShrink: 0,
				boxShadow: `0 0 4px ${color}66`,
			}} />
			{hover && pos && (
				<div style={{
					position: 'fixed', top: pos.top, left: pos.left, zIndex: 9999,
					background: '#2a1818', border: `1px solid ${color}44`, borderRadius: 4,
					padding: '6px 8px', fontSize: 10, color: '#e8dcc8', lineHeight: 1.4,
					width: 220, boxShadow: `0 4px 16px rgba(0,0,0,0.5)`,
					pointerEvents: 'none',
				}}>
					<div style={{ color, fontWeight: 700, fontSize: 9, textTransform: 'uppercase', marginBottom: 2 }}>
						{severity} ({warnings.length})
					</div>
					{warnings.slice(0, 2).map(w => (
						<div key={w.id} style={{ marginBottom: 3 }}>
							<div style={{ color: '#ccc' }}>{w.message}</div>
						</div>
					))}
					{warnings.length > 2 && (
						<div style={{ color: '#8a7e6b', fontSize: 9 }}>+{warnings.length - 2} more</div>
					)}
					{onNavigate && (
						<div style={{ color, fontSize: 9, marginTop: 3 }}>Click to view in Balance tab</div>
					)}
				</div>
			)}
		</span>
	);
}
