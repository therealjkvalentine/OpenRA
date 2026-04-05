import { useEffect, useState, useCallback, useRef } from 'react';
import { useModStore } from './stores/modStore';
import { ExplorerTree } from './components/explorer/ExplorerTree';
import { SpriteCanvas } from './components/canvas/SpriteCanvas';
import { PropertyInspector } from './components/inspector/PropertyInspector';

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
			if (side === 'left') {
				setLeftWidth(Math.max(140, Math.min(400, e.clientX - rect.left)));
			} else {
				setRightWidth(Math.max(180, Math.min(500, rect.right - e.clientX)));
			}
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

	if (error) return <div style={{ padding: 32, color: '#f38ba8' }}>Error: {error}</div>;

	return (
		<div style={{ height: '100vh', display: 'flex', flexDirection: 'column' }}>
			<header style={{
				height: 40, background: '#181825', borderBottom: '1px solid #313244',
				display: 'flex', alignItems: 'center', padding: '0 12px', gap: 12, flexShrink: 0,
			}}>
				<span style={{ fontSize: 13, fontWeight: 700, color: '#cba6f7' }}>OpenRA Mod Studio</span>
				{manifest && <span style={{ fontSize: 12, color: '#a6adc8', background: '#313244', padding: '1px 8px', borderRadius: 4 }}>{manifest.title}</span>}
				{loading && <span style={{ color: '#f9e2af', fontSize: 11 }}>Loading...</span>}
				{index && <span style={{ fontSize: 11, color: '#6c7086', marginLeft: 'auto' }}>{index.allActors.length} units | {index.factions.length} factions</span>}
			</header>

			<div ref={containerRef} style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
				{/* Left panel */}
				<div style={{ width: leftWidth, flexShrink: 0, overflow: 'auto', borderRight: '1px solid #313244' }}>
					<ExplorerTree />
				</div>
				{/* Left drag handle */}
				<div onMouseDown={() => startDrag('left')} style={{
					width: 4, cursor: 'col-resize', background: 'transparent', flexShrink: 0,
				}} onMouseEnter={e => (e.currentTarget.style.background = '#45475a')}
				   onMouseLeave={e => (e.currentTarget.style.background = 'transparent')} />
				{/* Center panel */}
				<div style={{
					flex: 1, overflow: 'auto', display: 'flex', flexDirection: 'column',
					alignItems: 'center', justifyContent: 'center', background: '#11111b',
				}}>
					<SpriteCanvas />
				</div>
				{/* Right drag handle */}
				<div onMouseDown={() => startDrag('right')} style={{
					width: 4, cursor: 'col-resize', background: 'transparent', flexShrink: 0,
				}} onMouseEnter={e => (e.currentTarget.style.background = '#45475a')}
				   onMouseLeave={e => (e.currentTarget.style.background = 'transparent')} />
				{/* Right panel */}
				<div style={{ width: rightWidth, flexShrink: 0, overflow: 'auto' }}>
					<PropertyInspector />
				</div>
			</div>
		</div>
	);
}
