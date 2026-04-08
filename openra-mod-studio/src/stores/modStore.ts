import { create } from 'zustand';
import type { ModManifest, ModIndex, ActorEntry } from '../lib/mod/types';
import type { SequenceImage } from '../lib/mod/types';
import { parseManifest, parseRules, parseSequences } from '../lib/mod/loader';
import { buildModIndex } from '../lib/mod/indexer';
import { parseFluent, resolveFluentName } from '../lib/mod/fluent';

/** Keys on ActorEntry that are editable via the property inspector. */
export type EditableActorKey = 'cost' | 'health' | 'speed' | 'armorType' | 'weapon' | 'sight' | 'buildPaletteOrder' | 'facings' | 'turnSpeed' | 'turretTurnSpeed';

interface ModState {
	modId: string;
	modPath: string;
	manifest: ModManifest | null;
	index: ModIndex | null;
	sequenceImages: Map<string, SequenceImage>;
	fluentMessages: Map<string, string>;
	selectedActor: ActorEntry | null;
	editedActorIds: string[];
	loading: boolean;
	error: string | null;

	loadMod: (modId: string) => Promise<void>;
	selectActor: (actorId: string) => void;
	updateActorProperty: (actorId: string, key: EditableActorKey, value: string) => void;
	resolveName: (fluentKey: string) => string;
}

export const useModStore = create<ModState>((set, get) => ({
	modId: 'ra',
	modPath: 'mods/ra',
	manifest: null,
	index: null,
	sequenceImages: new Map(),
	fluentMessages: new Map(),
	selectedActor: null,
	editedActorIds: [],
	loading: false,
	error: null,

	loadMod: async (modId: string) => {
		set({ loading: true, error: null, modId, modPath: `mods/${modId}` });

		try {
			// Fetch manifest
			const manifestRes = await fetch(`/api/mod/${modId}/manifest`);
			if (!manifestRes.ok) throw new Error(`Failed to load mod: ${manifestRes.statusText}`);
			const manifestYaml = await manifestRes.text();
			const manifest = parseManifest(manifestYaml, modId);

			// Fetch and parse fluent files for display names
			const fluentMessages = new Map<string, string>();
			const fluentFiles = extractFluentFiles(manifestYaml, modId);
			for (const ftlFile of fluentFiles) {
				try {
					const res = await fetch(`/api/mod/${modId}/file/${ftlFile}`);
					if (res.ok) {
						const text = await res.text();
						const messages = parseFluent(text);
						for (const [k, v] of messages) {
							fluentMessages.set(k, v);
						}
					}
				} catch {
					// Skip unavailable fluent files
				}
			}

			// Fetch and parse all rules files
			const allActors = [];
			for (const rulesFile of manifest.rulesFiles) {
				try {
					const res = await fetch(`/api/mod/${modId}/file/${rulesFile}`);
					if (res.ok) {
						const yaml = await res.text();
						allActors.push(...parseRules(yaml, rulesFile));
					}
				} catch { /* skip */ }
			}

			// Fetch and parse all sequence files
			const allSequenceImages: SequenceImage[] = [];
			const seqMap = new Map<string, SequenceImage>();
			for (const seqFile of manifest.sequenceFiles) {
				try {
					const res = await fetch(`/api/mod/${modId}/file/${seqFile}`);
					if (res.ok) {
						const yaml = await res.text();
						const images = parseSequences(yaml, seqFile);
						allSequenceImages.push(...images);
						for (const img of images) {
							seqMap.set(img.id, img);
						}
					}
				} catch { /* skip */ }
			}

			const index = buildModIndex(allActors, allSequenceImages);

			// Resolve display names from fluent
			for (const actor of index.allActors) {
				if (actor.displayName.startsWith('actor-')) {
					const resolved = resolveFluentName(actor.displayName, fluentMessages);
					if (resolved) {
						actor.displayName = resolved;
					}
				}
			}

			set({ manifest, index, sequenceImages: seqMap, fluentMessages, loading: false });

				// Auto-select Light Tank as default view
				const defaultActor = index.allActors.find(a => a.id === '1TNK') ?? index.allActors[0] ?? null;
				if (defaultActor) {
					set({ selectedActor: defaultActor });
				}
		} catch (err) {
			set({ error: String(err), loading: false });
		}
	},

	selectActor: (actorId: string) => {
		const { index } = get();
		if (!index) return;
		const actor = index.allActors.find(a => a.id === actorId) ?? null;
		set({ selectedActor: actor });
	},

	updateActorProperty: (actorId: string, key: EditableActorKey, value: string) => {
		const { index, selectedActor } = get();
		if (!index) return;

		const actor = index.allActors.find(a => a.id === actorId);
		if (!actor) return;

		// Parse value to the correct type and apply to actor
		const numKeys: string[] = ['cost', 'health', 'speed', 'buildPaletteOrder', 'facings', 'turnSpeed', 'turretTurnSpeed'];
		if (numKeys.includes(key)) {
			const num = value === '' || value === '-' ? null : parseInt(value, 10);
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			(actor as any)[key] = isNaN(num as number) ? null : num;
		} else {
			// String keys: armorType, weapon, sight
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			(actor as any)[key] = value === 'None' && key === 'weapon' ? null : value || null;
		}

		// Track which actors have been edited
		const editedActorIds = get().editedActorIds.includes(actorId)
			? get().editedActorIds
			: [...get().editedActorIds, actorId];

		// Create new index reference to trigger React re-renders
		const newIndex = { ...index, allActors: [...index.allActors] };
		const newSelected = selectedActor?.id === actorId ? { ...actor } : selectedActor;
		set({ index: newIndex, selectedActor: newSelected, editedActorIds });
	},

	resolveName: (fluentKey: string): string => {
		const { fluentMessages } = get();
		return resolveFluentName(fluentKey, fluentMessages) ?? fluentKey;
	},
}));

function extractFluentFiles(manifestYaml: string, modId: string): string[] {
	const files: string[] = [];
	const lines = manifestYaml.split('\n');
	let inFluent = false;
	for (const line of lines) {
		if (line.startsWith('FluentMessages:')) {
			inFluent = true;
			continue;
		}
		if (inFluent) {
			if (line.startsWith('\t') || line.startsWith('    ')) {
				const path = line.trim();
				if (path && !path.startsWith('#')) {
					const pipeIdx = path.indexOf('|');
					files.push(pipeIdx >= 0 ? path.slice(pipeIdx + 1) : path);
				}
			} else {
				inFluent = false;
			}
		}
	}
	return files;
}
