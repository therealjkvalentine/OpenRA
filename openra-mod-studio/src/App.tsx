import { useEffect } from 'react';
import { useModStore } from './stores/modStore';
import { ExplorerTree } from './components/explorer/ExplorerTree';
import { SpriteCanvas } from './components/canvas/SpriteCanvas';
import { PropertyInspector } from './components/inspector/PropertyInspector';

const styles = {
	container: {
		height: '100vh',
		display: 'flex',
		flexDirection: 'column' as const,
	},
	header: {
		height: 48,
		background: '#181825',
		borderBottom: '1px solid #313244',
		display: 'flex',
		alignItems: 'center',
		padding: '0 16px',
		gap: 16,
		flexShrink: 0,
	},
	title: {
		fontSize: '14px',
		fontWeight: 700,
		color: '#cba6f7',
	},
	modName: {
		fontSize: '13px',
		color: '#a6adc8',
		background: '#313244',
		padding: '2px 10px',
		borderRadius: 4,
	},
	stats: {
		fontSize: '12px',
		color: '#6c7086',
		marginLeft: 'auto',
	},
	panels: {
		flex: 1,
		display: 'grid',
		gridTemplateColumns: '220px 1fr 300px',
		overflow: 'hidden',
	},
	panel: {
		overflow: 'auto',
		borderRight: '1px solid #313244',
	},
	centerPanel: {
		overflow: 'auto',
		display: 'flex',
		flexDirection: 'column' as const,
		alignItems: 'center',
		justifyContent: 'center',
		background: '#11111b',
	},
};

export function App() {
	const { modId, manifest, index, loading, error, loadMod } = useModStore();

	useEffect(() => {
		loadMod('ra');
	}, [loadMod]);

	if (error) {
		return <div style={{ padding: 32, color: '#f38ba8' }}>Error: {error}</div>;
	}

	return (
		<div style={styles.container}>
			<header style={styles.header}>
				<span style={styles.title}>OpenRA Mod Studio</span>
				{manifest && <span style={styles.modName}>{manifest.title}</span>}
				{loading && <span style={{ color: '#f9e2af', fontSize: 12 }}>Loading...</span>}
				{index && (
					<span style={styles.stats}>
						{index.allActors.length} units | {index.factions.length} factions
					</span>
				)}
			</header>

			<div style={styles.panels}>
				<div style={styles.panel}>
					<ExplorerTree />
				</div>
				<div style={styles.centerPanel}>
					<SpriteCanvas />
				</div>
				<div style={{ ...styles.panel, borderRight: 'none' }}>
					<PropertyInspector />
				</div>
			</div>
		</div>
	);
}
