import { useState, useMemo, useEffect } from 'react';
import { useModStore } from '../../stores/modStore';
import type { FactionGroup, QueueGroup, ActorEntry } from '../../lib/mod/types';

const styles = {
	container: { padding: '0' },
	modPath: {
		padding: '8px 12px',
		fontSize: 11,
		color: '#6c7086',
		background: '#181825',
		borderBottom: '1px solid #313244',
		fontFamily: 'monospace',
		letterSpacing: '0.3px',
	},
	searchInput: {
		width: 'calc(100% - 16px)',
		margin: '4px 8px 8px',
		padding: '6px 8px',
		background: '#313244',
		border: '1px solid #45475a',
		borderRadius: 4,
		color: '#cdd6f4',
		fontSize: 12,
		outline: 'none',
	},
	section: { marginBottom: 4 },
	sectionHeader: {
		padding: '4px 8px',
		fontSize: 12,
		fontWeight: 700,
		color: '#a6adc8',
		cursor: 'pointer',
		display: 'flex',
		alignItems: 'center',
		gap: 4,
		userSelect: 'none' as const,
	},
	queueHeader: {
		padding: '3px 8px 3px 24px',
		fontSize: 11,
		fontWeight: 600,
		color: '#7f849c',
		cursor: 'pointer',
		display: 'flex',
		alignItems: 'center',
		gap: 4,
		userSelect: 'none' as const,
	},
	actorItem: {
		padding: '3px 8px 3px 40px',
		fontSize: 12,
		cursor: 'pointer',
		display: 'flex',
		alignItems: 'center',
		gap: 6,
		userSelect: 'none' as const,
		color: '#cdd6f4',
	},
	actorItemSelected: {
		background: '#45475a',
	},
	actorItemHover: {
		background: '#313244',
	},
	cost: {
		marginLeft: 'auto',
		fontSize: 10,
		color: '#6c7086',
	},
	badge: {
		fontSize: 10,
		color: '#6c7086',
		marginLeft: 4,
	},
	chevron: {
		fontSize: 10,
		width: 12,
		textAlign: 'center' as const,
		color: '#6c7086',
	},
};

export function ExplorerTree() {
	const { index, selectedActor, selectActor, modPath } = useModStore();
	const [search, setSearch] = useState('');
	const [expanded, setExpanded] = useState<Set<string>>(new Set());

	// Auto-expand all groups when index first loads
	useEffect(() => {
		if (!index) return;
		const defaults = new Set<string>(['unaffiliated']);
		for (const faction of index.factions) {
			defaults.add(faction.id);
			for (const queue of faction.queues) {
				defaults.add(`${faction.id}:${queue.queueType}`);
			}
		}
		setExpanded(defaults);
	}, [index]);

	const toggle = (id: string) => {
		setExpanded(prev => {
			const next = new Set(prev);
			if (next.has(id)) next.delete(id);
			else next.add(id);
			return next;
		});
	};

	const filteredIndex = useMemo(() => {
		if (!index || !search) return index;
		const q = search.toLowerCase();
		const filterActors = (actors: ActorEntry[]) =>
			actors.filter(a => a.id.toLowerCase().includes(q) || a.displayName.toLowerCase().includes(q));

		return {
			...index,
			factions: index.factions.map(f => ({
				...f,
				queues: f.queues.map(q => ({ ...q, actors: filterActors(q.actors) })).filter(q => q.actors.length > 0),
			})).filter(f => f.queues.length > 0),
			unaffiliated: filterActors(index.unaffiliated),
		};
	}, [index, search]);

	if (!filteredIndex) return <div style={{ padding: 16, color: '#6c7086', fontSize: 12 }}>Loading mod...</div>;

	return (
		<div style={styles.container}>
			<div style={styles.modPath}>{modPath}/</div>
			<div style={{ padding: '8px 0' }}>
			<input
				style={styles.searchInput}
				placeholder="Search units..."
				value={search}
				onChange={e => setSearch(e.target.value)}
			/>

			{filteredIndex.factions.map(faction => (
				<FactionSection
					key={faction.id}
					faction={faction}
					expanded={expanded}
					toggle={toggle}
					selectedActor={selectedActor}
					selectActor={selectActor}
				/>
			))}

			{filteredIndex.unaffiliated.length > 0 && (
				<div style={styles.section}>
					<div style={styles.sectionHeader} onClick={() => toggle('unaffiliated')}>
						<span style={styles.chevron}>{expanded.has('unaffiliated') ? '\u25BC' : '\u25B6'}</span>
						Shared <span style={styles.badge}>({filteredIndex.unaffiliated.length})</span>
					</div>
					{expanded.has('unaffiliated') && filteredIndex.unaffiliated.map(actor => (
						<ActorItem
							key={actor.id}
							actor={actor}
							selected={selectedActor?.id === actor.id}
							onClick={() => selectActor(actor.id)}
						/>
					))}
				</div>
			)}
			</div>
		</div>
	);
}

function FactionSection({ faction, expanded, toggle, selectedActor, selectActor }: {
	faction: FactionGroup;
	expanded: Set<string>;
	toggle: (id: string) => void;
	selectedActor: ActorEntry | null;
	selectActor: (id: string) => void;
}) {
	const totalActors = faction.queues.reduce((sum, q) => sum + q.actors.length, 0);
	const isExpanded = expanded.has(faction.id);

	return (
		<div style={styles.section}>
			<div style={styles.sectionHeader} onClick={() => toggle(faction.id)}>
				<span style={styles.chevron}>{isExpanded ? '\u25BC' : '\u25B6'}</span>
				{faction.displayName} <span style={styles.badge}>({totalActors})</span>
			</div>
			{isExpanded && faction.queues.map(queue => (
				<QueueSection
					key={queue.queueType}
					queue={queue}
					factionId={faction.id}
					expanded={expanded}
					toggle={toggle}
					selectedActor={selectedActor}
					selectActor={selectActor}
				/>
			))}
		</div>
	);
}

function QueueSection({ queue, factionId, expanded, toggle, selectedActor, selectActor }: {
	queue: QueueGroup;
	factionId: string;
	expanded: Set<string>;
	toggle: (id: string) => void;
	selectedActor: ActorEntry | null;
	selectActor: (id: string) => void;
}) {
	const queueKey = `${factionId}:${queue.queueType}`;
	const isExpanded = expanded.has(queueKey);

	return (
		<div>
			<div style={styles.queueHeader} onClick={() => toggle(queueKey)}>
				<span style={styles.chevron}>{isExpanded ? '\u25BC' : '\u25B6'}</span>
				{queue.queueType} <span style={styles.badge}>({queue.actors.length})</span>
			</div>
			{isExpanded && queue.actors.map(actor => (
				<ActorItem
					key={actor.id}
					actor={actor}
					selected={selectedActor?.id === actor.id}
					onClick={() => selectActor(actor.id)}
				/>
			))}
		</div>
	);
}

function ActorItem({ actor, selected, onClick }: {
	actor: ActorEntry;
	selected: boolean;
	onClick: () => void;
}) {
	const [hover, setHover] = useState(false);

	return (
		<div
			style={{
				...styles.actorItem,
				...(selected ? styles.actorItemSelected : {}),
				...(hover && !selected ? styles.actorItemHover : {}),
			}}
			onClick={onClick}
			onMouseEnter={() => setHover(true)}
			onMouseLeave={() => setHover(false)}
		>
			<span>
				{actor.displayName !== actor.id
					? <>{actor.displayName} <span style={{ color: '#6c7086' }}>({actor.id})</span></>
					: actor.id
				}
			</span>
			{actor.cost !== null && <span style={styles.cost}>${actor.cost}</span>}
		</div>
	);
}
