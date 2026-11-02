import { useState } from 'react';

import { STORAGE_KEYS } from '@/constants/storageKeys';
import { parseStoredWidth, SIDEBAR_DEFAULT_WIDTH } from '@/domain/layout/sidebarWidth';
import { readPreference, writePreference } from '@/lib/preferenceStorage';

export type SidebarWidth = {
	readonly width: number;
	// Already within the limits (`clampSidebarWidth`).
	readonly setWidth: (width: number) => void;
	readonly reset: () => void;
};

/**
 * The sidebar's width the person chose, kept in the browser for the next visit.
 */
export function useSidebarWidth(): SidebarWidth {
	const [width, setStateWidth] = useState(() => parseStoredWidth(readPreference(STORAGE_KEYS.sidebarWidth)));

	function setWidth(next: number): void {
		setStateWidth(next);
		writePreference(STORAGE_KEYS.sidebarWidth, String(next));
	}

	return { width, setWidth, reset: () => setWidth(SIDEBAR_DEFAULT_WIDTH) };
}
