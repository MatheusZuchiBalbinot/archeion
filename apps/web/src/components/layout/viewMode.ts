import { createContext, useContext } from 'react';

export type ViewMode = 'list' | 'grid';

export type ViewModeApi = {
	readonly viewMode: ViewMode;
	readonly setViewMode: (viewMode: ViewMode) => void;
};

export const VIEW_MODES: ReadonlyArray<ViewMode> = ['list', 'grid'];

export const ViewModeContext = createContext<ViewModeApi | null>(null);

/**
 * How the drive's items are laid out, the same on every page, as the person last picked it.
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
