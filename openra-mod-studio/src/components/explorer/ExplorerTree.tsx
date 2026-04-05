import { useState, useMemo, useEffect } from 'react';
import { useModStore } from '../../stores/modStore';
import type { FactionGroup, QueueGroup, ActorEntry } from '../../lib/mod/types';

const styles = {
	container: { padding: '0' },
	modPathBar: {
		padding: '6px 8px', fontSize: 11, color: '#8a7e6b',
		background: '#301c1c', borderBottom: '1px solid #4a2828',
		display: 'flex', alignItems: 'center', gap: 4,
	},
	modPathText: {
		fontFamily: 'monospace', letterSpacing: '0.3px', flex: 1,
		overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const,
	},
	pathBtn: {
		background: 'none', border: '1px solid #5a3838', borderRadius: 3,
		color: '#a89880', fontSize: 10, padding: '1px 6px', cursor: 'pointer', flexShrink: 0,
	},
	searchInput: {
		width: 'calc(100% - 12px)', margin: '4px 6px 6px', padding: '5px 7px',
		background: '#3a2020', border: '1px solid #5a3838', borderRadius: 4,
		color: '#e8dcc8', fontSize: 12, outline: 'none',
	},
	section: { marginBottom: 2 },
	sectionHeader: {
		padding: '3px 6px', fontSize: 12, fontWeight: 700, color: '#d4a843',
		cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 3,
		userSelect: 'none' as const,
	},
	queueHeader: {
		padding: '2px 6px 2px 18px', fontSize: 11, fontWeight: 600, color: '#a89880',
		cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 3,
		userSelect: 'none' as const,
	},
	actorItem: {
		padding: '2px 6px 2px 30px', fontSize: 11, cursor: 'pointer',
		userSelect: 'none' as const, color: '#e8dcc8',
		whiteSpace: 'nowrap' as const, overflow: 'hidden', textOverflow: 'ellipsis',
	},
	actorItemSelected: { background: '#5a3030' },
	actorItemHover: { background: '#3a2020' },
	badge: { fontSize: 10, color: '#8a7e6b', marginLeft: 3 },
	chevron: { fontSize: 9, width: 10, textAlign: 'center' as const, color: '#8a7e6b' },
	idSpan: { color: '#6b5a48', fontSize: 10 },
};

export function ExplorerTree() {
	const { index, selectedActor, selectActor, modPath, modId } = useModStore();
	const [search, setSearch] = useState('');
	const [expanded, setExpanded] = useState<Set<string>>(new Set());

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

	const handleCopy = async () => {
		const name = prompt(`New mod name (copy of ${modId}):`, `${modId}-new`);
		if (!name) return;
		try {
			const res = await fetch(`/api/mod/${modId}/copy`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ newName: name }),
			});
			const data = await res.json();
			if (data.ok) {
				alert(`Mod copied to mods/${name}/`);
			} else {
				alert(`Error: ${data.error}`);
			}
		} catch (e) {
			alert(`Failed to copy: ${e}`);
		}
	};

	const handleOpen = () => {
		// Open the parent mods/ directory so they can see all mods
		fetch('/api/open-mods-dir', { method: 'POST' });
	};

	if (!filteredIndex) return <div style={{ padding: 16, color: '#6c7086', fontSize: 12 }}>Loading mod...</div>;

	return (
		<div style={styles.container}>
			<div style={styles.modPathBar}>
				<span style={styles.modPathText}>{modPath}/</span>
				<button style={styles.pathBtn} onClick={handleCopy} title="Copy this mod to a new directory for editing">
					Copy
				</button>
				<button style={styles.pathBtn} onClick={handleOpen} title="Open mods directory in file manager">
					Open
				</button>
			</div>
			<div style={{ padding: '4px 0' }}>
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
			{actor.displayName !== actor.id
				? <>{actor.displayName} <span style={styles.idSpan}>({actor.id})</span></>
				: actor.id
			}
		</div>
	);
}
