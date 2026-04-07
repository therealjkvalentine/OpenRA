import { useEffect, useState, useCallback, useRef } from 'react';
import { useModStore } from './stores/modStore';
import { ExplorerTree } from './components/explorer/ExplorerTree';
import { SpriteCanvas } from './components/canvas/SpriteCanvas';
import { PropertyInspector } from './components/inspector/PropertyInspector';

// RA game chrome colors
const C = {
	headerBg: '#3a1c1c',
	headerBorder: '#5a3030',
	panelBg: '#2a1818',
	centerBg: '#1a1210',
	border: '#4a2828',
	accent: '#d4a843',
	text: '#e8dcc8',
	textDim: '#8a7e6b',
	dragHover: '#6b3030',
};

export function App() {
	const { manifest, index, loading, error, loadMod } = useModStore();
	const [leftWidth, setLeftWidth] = useState(200);
	const [rightWidth, setRightWidth] = useState(260);
	const containerRef = useRef<HTMLDivElement>(null);

	useEffect(() => { loadMod('ra'); }, [loadMod]);

	const startDrag = useCallback((side: 'left' | 'right') => {
		const onMove = (e: MouseEvent) => {
			if (!containerRef.current) return;
			const rect = containerRef.current.getBoundingClientRect();
			if (side === 'left') setLeftWidth(Math.max(140, Math.min(400, e.clientX - rect.left)));
			else setRightWidth(Math.max(180, Math.min(500, rect.right - e.clientX)));
		};
		const onUp = () => {
			document.removeEventListener('mousemove', onMove);
			document.removeEventListener('mouseup', onUp);
			document.body.style.cursor = '';
			document.body.style.userSelect = '';
		};
		document.addEventListener('mousemove', onMove);
		document.addEventListener('mouseup', onUp);
		document.body.style.cursor = 'col-resize';
		document.body.style.userSelect = 'none';
	}, []);

	if (error) return <div style={{ padding: 32, color: '#f38b8b' }}>Error: {error}</div>;

	return (
		<div style={{ height: '100vh', display: 'flex', flexDirection: 'column' }}>
			<header style={{
				height: 38, background: C.headerBg, borderBottom: `1px solid ${C.headerBorder}`,
				display: 'flex', alignItems: 'center', padding: '0 12px', gap: 12, flexShrink: 0,
			}}>
				<span style={{ fontSize: 13, fontWeight: 700, color: C.accent }}>OpenRA Mod Studio</span>
				{manifest && <span style={{ fontSize: 12, color: C.text, background: '#4a2828', padding: '1px 8px', borderRadius: 4 }}>{manifest.title}</span>}
				{loading && <span style={{ color: C.accent, fontSize: 11 }}>Loading...</span>}
				{index && <span style={{ fontSize: 11, color: C.textDim, marginLeft: 'auto' }}>{index.allActors.length} units | {index.factions.length} factions</span>}
			</header>

			<div ref={containerRef} style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
				<div style={{ width: leftWidth, flexShrink: 0, overflow: 'auto', borderRight: `1px solid ${C.border}`, background: C.panelBg }}>
					<ExplorerTree />
				</div>
				<div onMouseDown={() => startDrag('left')} style={{
					width: 4, cursor: 'col-resize', background: 'transparent', flexShrink: 0,
				}} onMouseEnter={e => (e.currentTarget.style.background = C.dragHover)}
				   onMouseLeave={e => (e.currentTarget.style.background = 'transparent')} />
				<div style={{
					flex: 1, overflow: 'auto', display: 'flex', flexDirection: 'column',
					alignItems: 'center', background: C.centerBg,
				}}>
					{/* Spacer pushes content toward center when it fits, disappears when it overflows */}
					<div style={{ flex: '1 0 0' }} />
					<SpriteCanvas />
					<div style={{ flex: '1 0 0' }} />
				</div>
				<div onMouseDown={() => startDrag('right')} style={{
					width: 4, cursor: 'col-resize', background: 'transparent', flexShrink: 0,
				}} onMouseEnter={e => (e.currentTarget.style.background = C.dragHover)}
				   onMouseLeave={e => (e.currentTarget.style.background = 'transparent')} />
				<div style={{ width: rightWidth, flexShrink: 0, overflow: 'auto', background: C.panelBg }}>
					<PropertyInspector />
				</div>
			</div>
		</div>
	);
}
