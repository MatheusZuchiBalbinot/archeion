import { useEffect, useLayoutEffect, useRef } from 'react';

import { useShortcutsSettings } from './shortcutsContext';

// Where a key is text, not a command.
const TYPING_ELEMENTS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

/**
 * Runs `onKey` when `key` is pressed alone (no Ctrl, Alt or Meta), unless shortcuts are off, the
 * person is typing in a field, or a dialog is open (it owns the keyboard then).
 */
export function useShortcut(key: string, onKey: () => void): void {
	const { isEnabled } = useShortcutsSettings();
	const onKeyRef = useRef(onKey);

	// The latest callback without re-subscribing on every render.
	useLayoutEffect(() => {
		onKeyRef.current = onKey;
	}, [onKey]);

	useEffect(() => {
		if (!isEnabled) {
			return;
		}

		function handleKeyDown(event: KeyboardEvent): void {
			// Caps Lock or Shift does not change which shortcut a letter is.
			const isPlainKey = event.key.toLowerCase() === key.toLowerCase() && !event.ctrlKey && !event.altKey && !event.metaKey;
			const isDialogOpen = document.querySelector('dialog[open]') !== null;
			const isForShortcut = isPlainKey && !isTyping(event.target) && !isDialogOpen;

			if (!isForShortcut) {
				return;
			}

			event.preventDefault();
			onKeyRef.current();
		}

		document.addEventListener('keydown', handleKeyDown);

		return () => document.removeEventListener('keydown', handleKeyDown);
	}, [key, isEnabled]);
}

function isTyping(target: EventTarget | null): boolean {
	return target instanceof HTMLElement && (TYPING_ELEMENTS.has(target.tagName) || target.isContentEditable);
}
