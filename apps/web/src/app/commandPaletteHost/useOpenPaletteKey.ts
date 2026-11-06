import { useEffect } from 'react';

import { useLatest } from '@/hooks/useLatest';

const PALETTE_KEY = 'k';

/**
 * Runs `onOpen` on Ctrl+K (Cmd+K on a Mac). A combination, not a single key, so it never gets in
 * the way of text, and it works from inside a field too.
 */
export function useOpenPaletteKey(onOpen: () => void): void {
	const onOpenRef = useLatest(onOpen);

	useEffect(() => {
		function handleKeyDown(event: KeyboardEvent): void {
			const isOpenCombination = event.key.toLowerCase() === PALETTE_KEY && (event.ctrlKey || event.metaKey);

			if (!isOpenCombination) {
				return;
			}

			event.preventDefault();
			onOpenRef.current();
		}

		document.addEventListener('keydown', handleKeyDown);

		return () => document.removeEventListener('keydown', handleKeyDown);
	}, [onOpenRef]);
}
