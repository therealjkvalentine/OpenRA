import { create } from 'zustand';
import type { BalanceWarning, BalanceProperty } from '../lib/balance/balance-types';
import type { ActorEntry } from '../lib/mod/types';
import { runBalanceAnalysis } from '../lib/balance/balance-engine';
import { getReferenceData } from '../lib/balance/balance-reference';
import { ALL_BALANCE_RULES } from '../lib/balance/balance-rules';

interface BalanceState {
	warnings: BalanceWarning[];
	dismissedIds: string[]; // array instead of Set for Zustand compatibility
	lastRunTimestamp: number;

	runAnalysis: (actors: ActorEntry[], editedActorIds?: string[]) => void;
	dismissWarning: (id: string) => void;
	undismissWarning: (id: string) => void;
	clearDismissals: () => void;
}

function loadDismissed(): string[] {
	try {
		const raw = localStorage.getItem('balance-dismissed');
		if (raw) return JSON.parse(raw);
	} catch { /* ignore */ }
	return [];
}

function saveDismissed(ids: string[]) {
	try {
		localStorage.setItem('balance-dismissed', JSON.stringify(ids));
	} catch { /* ignore */ }
}

export const useBalanceStore = create<BalanceState>((set, get) => ({
	warnings: [],
	dismissedIds: loadDismissed(),
	lastRunTimestamp: 0,

	runAnalysis: (actors: ActorEntry[], editedActorIds?: string[]) => {
		const ref = getReferenceData();
		const mapped = actors.map(a => ({
			id: a.id,
			cost: a.cost,
			health: a.health,
			speed: a.speed,
			armorType: a.armorType,
			weapon: a.weapon,
			weaponSecondary: a.weaponSecondary,
			sight: a.sight,
			queue: a.queue,
			faction: a.faction,
			inheritsFrom: a.inheritsFrom,
		}));
		const warnings = runBalanceAnalysis(mapped, ref, ALL_BALANCE_RULES, editedActorIds);
		set({ warnings, lastRunTimestamp: Date.now() });
	},

	dismissWarning: (id: string) => {
		const next = [...get().dismissedIds, id];
		saveDismissed(next);
		set({ dismissedIds: next });
	},

	undismissWarning: (id: string) => {
		const next = get().dismissedIds.filter(d => d !== id);
		saveDismissed(next);
		set({ dismissedIds: next });
	},

	clearDismissals: () => {
		saveDismissed([]);
		set({ dismissedIds: [] });
	},
}));

// ── Selectors (non-hook, use getState) ──

export function getWarningCounts(): { critical: number; warning: number; info: number } {
	const { warnings, dismissedIds } = useBalanceStore.getState();
	const dismissed = new Set(dismissedIds);
	const active = warnings.filter(w => !dismissed.has(w.id));
	return {
		critical: active.filter(w => w.severity === 'critical').length,
		warning: active.filter(w => w.severity === 'warning').length,
		info: active.filter(w => w.severity === 'info').length,
	};
}
