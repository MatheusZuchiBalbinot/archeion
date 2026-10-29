import { useCallback, useMemo, useState, type ReactElement, type ReactNode } from 'react';

import { STORAGE_KEYS } from '@/app/storageKeys';

import { isViewMode, ViewModeContext, type ViewMode } from './viewMode';

type ViewModeProviderProps = {
	readonly children: ReactNode;
};

const DEFAULT_VIEW_MODE: ViewMode = 'list';

export default function ViewModeProvider({ children }: ViewModeProviderProps): ReactElement {
	const [viewMode, setViewModeState] = useState<ViewMode>(readStoredViewMode);
	const setViewMode = useCallback((next: ViewMode) => {
		setViewModeState(next);
		storeViewMode(next);
	}, []);
	// Stable while the mode stays, so the pages that read it do not re-render for nothing.
	const api = useMemo(() => ({ viewMode, setViewMode }), [viewMode, setViewMode]);

	return <ViewModeContext value={api}>{children}</ViewModeContext>;
}

function readStoredViewMode(): ViewMode {
	try {
		const stored = localStorage.getItem(STORAGE_KEYS.viewMode);

		return isViewMode(stored) ? stored : DEFAULT_VIEW_MODE;
	} catch {
		// Blocked storage: start from the default.
		return DEFAULT_VIEW_MODE;
	}
}

function storeViewMode(viewMode: ViewMode): void {
	try {
		localStorage.setItem(STORAGE_KEYS.viewMode, viewMode);
	} catch {
		// Storage can be blocked (private mode, a policy): the choice then lasts until the page closes.
	}
}
