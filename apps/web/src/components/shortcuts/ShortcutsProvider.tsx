import { useCallback, useMemo, useState, type ReactElement, type ReactNode } from 'react';

import { STORAGE_KEYS } from '@/constants/storageKeys';

import { ShortcutsContext } from './shortcutsContext';
import ShortcutsDialog from './ShortcutsDialog';
import { useShortcut } from './useShortcut';

type ShortcutsProviderProps = {
	readonly children: ReactNode;
};

const DISABLED_VALUE = 'off';

export default function ShortcutsProvider({ children }: ShortcutsProviderProps): ReactElement {
	const [isEnabled, setEnabledState] = useState(readStoredEnabled);
	const [isHelpOpen, setIsHelpOpen] = useState(false);
	const setEnabled = useCallback((next: boolean) => {
		setEnabledState(next);
		storeEnabled(next);
	}, []);
	const openHelp = useCallback(() => setIsHelpOpen(true), []);
	const settings = useMemo(() => ({ isEnabled, setEnabled, openHelp }), [isEnabled, setEnabled, openHelp]);

	return (
		<ShortcutsContext value={settings}>
			<HelpShortcut onHelp={openHelp} />
			{children}
			{isHelpOpen && <ShortcutsDialog onClose={() => setIsHelpOpen(false)} />}
		</ShortcutsContext>
	);
}

// "?" opens the list; a component of its own so it reads the settings from the provider above it.
function HelpShortcut({ onHelp }: { readonly onHelp: () => void }): null {
	useShortcut('?', onHelp);

	return null;
}

function readStoredEnabled(): boolean {
	try {
		return localStorage.getItem(STORAGE_KEYS.shortcuts) !== DISABLED_VALUE;
	} catch {
		// Blocked storage: shortcuts start on.
		return true;
	}
}

function storeEnabled(isEnabled: boolean): void {
	try {
		if (isEnabled) {
			localStorage.removeItem(STORAGE_KEYS.shortcuts);

			return;
		}

		localStorage.setItem(STORAGE_KEYS.shortcuts, DISABLED_VALUE);
	} catch {
		// Blocked storage: the choice lasts until the page closes.
	}
}
