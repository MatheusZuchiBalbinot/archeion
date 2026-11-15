import { useEffect } from 'react';

// A sign the person is about to act: the module arrives while the pointer travels or the keys move.
const INTERACTIONS = ['pointerdown', 'pointermove', 'keydown'] as const;
const INTERACTION_OPTIONS: AddEventListenerOptions = { capture: true, passive: true };

/**
 * Fetches a module loaded on demand at the person's first interaction with the page, so the first
 * time it is needed it is already there. Not when the page goes idle: that came while the page
 * waited for its data, and the module took bandwidth and parse time from the first screen. Nor after
 * the largest paint: the browser reports the sidebar's name first and the page's title later.
 */
export function usePreloadOnFirstInteraction(load: () => Promise<unknown>): void {
	useEffect(() => {
		function stopListening(): void {
			for (const interaction of INTERACTIONS) {
				window.removeEventListener(interaction, preload, INTERACTION_OPTIONS);
			}
		}

		function preload(): void {
			stopListening();
			// A failed preload is retried by the lazy import itself when the module is first used.
			void load().catch(() => undefined);
		}

		for (const interaction of INTERACTIONS) {
			window.addEventListener(interaction, preload, INTERACTION_OPTIONS);
		}

		return stopListening;
	}, [load]);
}
