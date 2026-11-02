import { useState } from 'react';

import { STORAGE_KEYS } from '@/constants/storageKeys';
import { parseCollapsedSections, type NavSectionKey } from '@/domain/layout/navSections';
import { readPreference, writePreference } from '@/lib/preferenceStorage';

export type NavSectionFold = {
	readonly isCollapsed: boolean;
	readonly onToggle: () => void;
};

export type CollapsedNavSections = {
	readonly foldOf: (key: NavSectionKey) => NavSectionFold;
};

/**
 * Which of the sidebar's sections the person folded, kept in the browser for the next visit.
 */
export function useCollapsedNavSections(): CollapsedNavSections {
	const [collapsed, setCollapsed] = useState(() => parseCollapsedSections(readPreference(STORAGE_KEYS.navCollapsed)));

	function toggle(key: NavSectionKey): void {
		const next = new Set(collapsed);

		if (!next.delete(key)) {
			next.add(key);
		}

		setCollapsed(next);
		writePreference(STORAGE_KEYS.navCollapsed, JSON.stringify([...next]));
	}

	return { foldOf: (key) => ({ isCollapsed: collapsed.has(key), onToggle: () => toggle(key) }) };
}
