import { createContext, useContext } from 'react';

import type { ChildrenOrder } from '@/domain/folders/childrenOrder';

import type { GroupBy } from './domain/itemGroups/itemGroups';

export type ViewMode = 'list' | 'grid';

export type ViewModeApi = {
	readonly viewMode: ViewMode;
	readonly setViewMode: (viewMode: ViewMode) => void;
	// How folders list, the same in every folder, as in the known drives.
	readonly order: ChildrenOrder;
	readonly setOrder: (order: ChildrenOrder) => void;
	// Headed groups in the lists of items: by kind or by when they changed.
	readonly groupBy: GroupBy;
	readonly setGroupBy: (groupBy: GroupBy) => void;
	// The details panel, left open on every page until the person closes it.
	readonly isDetailsOpen: boolean;
	readonly setDetailsOpen: (isOpen: boolean) => void;
};

export const VIEW_MODES: ReadonlyArray<ViewMode> = ['list', 'grid'];

export const ViewModeContext = createContext<ViewModeApi | null>(null);

/**
 * How the drive's items are laid out and ordered, the same on every page, as the person last picked it.
 */
export function useViewMode(): ViewModeApi {
	const api = useContext(ViewModeContext);

	if (api === null) {
		throw new Error('useViewMode must be used inside ViewModeProvider');
	}

	return api;
}

export function isViewMode(value: unknown): value is ViewMode {
	return VIEW_MODES.some((mode) => mode === value);
}
