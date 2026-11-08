import { useEffect } from 'react';

import { KEY } from '@/constants/archeion';
import { useLatest } from '@/hooks/useLatest';

// Delete, and Backspace for keyboards without a separate Delete key, as in the list.
const TRASH_KEYS: ReadonlySet<string> = new Set([KEY.delete, KEY.backspace]);
// Where the keys belong to typing (the PDF's search field, a name being edited).
const TYPING_SELECTOR = 'input, textarea, [contenteditable="true"]';

/**
 * Delete in the preview sends the file on screen to the trash, as in the list behind it: sorting
 * photos one after another without leaving the preview. The toast can undo it.
 */
export function usePreviewTrashKey(isActive: boolean, onTrash: () => void): void {
	const onTrashRef = useLatest(onTrash);

	useEffect(() => {
		if (!isActive) {
			return;
		}

		function handleKeyDown(event: KeyboardEvent): void {
			const hasModifier = event.ctrlKey || event.metaKey || event.altKey;
			const isTyping = event.target instanceof Element && event.target.closest(TYPING_SELECTOR) !== null;
			const isTrashKey = TRASH_KEYS.has(event.key) && !hasModifier && !isTyping;

			if (!isTrashKey) {
				return;
			}

			event.preventDefault();
			onTrashRef.current();
		}

		document.addEventListener('keydown', handleKeyDown);

		return () => document.removeEventListener('keydown', handleKeyDown);
	}, [isActive, onTrashRef]);
}
