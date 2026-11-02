import { createContext, useContext } from 'react';

export type ShortcutsSettings = {
	readonly isEnabled: boolean;
	readonly setEnabled: (isEnabled: boolean) => void;
	readonly openHelp: () => void;
};

export const ShortcutsContext = createContext<ShortcutsSettings | null>(null);

/**
 * Whether single-key shortcuts are on (they can be turned off, WCAG 2.1.4), and the way to their list.
 */
export function useShortcutsSettings(): ShortcutsSettings {
	const settings = useContext(ShortcutsContext);

	if (settings === null) {
		throw new Error('useShortcutsSettings must be used inside ShortcutsProvider');
	}

	return settings;
}
