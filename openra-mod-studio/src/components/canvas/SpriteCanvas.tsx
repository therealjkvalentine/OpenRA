import { useModStore } from '../../stores/modStore';
import { IconGenerator } from '../ai/IconGenerator';

const styles = {
	placeholder: {
		color: '#6c7086',
		fontSize: 14,
		textAlign: 'center' as const,
	},
	container: {
		display: 'flex',
		flexDirection: 'column' as const,
		alignItems: 'center',
		gap: 12,
	},
	actorName: {
		fontSize: 18,
		fontWeight: 700,
		color: '#cdd6f4',
	},
	info: {
		fontSize: 12,
		color: '#a6adc8',
		display: 'flex',
		gap: 16,
	},
	infoItem: {
		background: '#313244',
		padding: '4px 10px',
		borderRadius: 4,
	},
	spriteArea: {
		width: 200,
		height: 200,
		background: 'repeating-conic-gradient(#1e1e2e 0% 25%, #181825 0% 50%) 50% / 20px 20px',
		borderRadius: 8,
		border: '1px solid #313244',
		display: 'flex',
		alignItems: 'center',
		justifyContent: 'center',
		color: '#45475a',
		fontSize: 12,
	},
};

export function SpriteCanvas() {
	const { selectedActor, sequenceImages } = useModStore();

	if (!selectedActor) {
		return (
			<div style={styles.placeholder}>
				Select a unit from the tree to preview
			</div>
		);
	}

	const seqImage = sequenceImages.get(selectedActor.sequenceImageId);
	const sequences = seqImage?.sequences ?? [];

	return (
		<div style={styles.container}>
			<div style={styles.actorName}>{selectedActor.displayName}</div>
			<div style={styles.info}>
				<span style={styles.infoItem}>{selectedActor.id}</span>
				{selectedActor.cost !== null && <span style={styles.infoItem}>${selectedActor.cost}</span>}
				<span style={styles.infoItem}>{selectedActor.facings} facings</span>
				<span style={styles.infoItem}>{sequences.length} sequences</span>
			</div>
			<div style={styles.spriteArea}>
				{selectedActor.bodyFilename ?? 'No sprite file'}
			</div>
			{selectedActor.iconFilename && (
				<div style={{ fontSize: 11, color: '#6c7086' }}>
					Icon: {selectedActor.iconFilename}
				</div>
			)}
			<IconGenerator />
		</div>
	);
}
