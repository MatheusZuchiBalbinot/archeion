import { useCallback, useMemo, useState, type ReactElement, type ReactNode } from 'react';

import { STORAGE_KEYS } from '@/constants/storageKeys';
import { readPreference, removePreference, writePreference } from '@/lib/preferenceStorage';

import { ShortcutsContext } from '../shortcutsContext/shortcutsContext';
import ShortcutsDialog from '../ShortcutsDialog/ShortcutsDialog';
import { useShortcut } from '../useShortcut/useShortcut';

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
	return readPreference(STORAGE_KEYS.shortcuts) !== DISABLED_VALUE;
}

function storeEnabled(isEnabled: boolean): void {
	if (isEnabled) {
		removePreference(STORAGE_KEYS.shortcuts);

		return;
	}

	writePreference(STORAGE_KEYS.shortcuts, DISABLED_VALUE);
}
