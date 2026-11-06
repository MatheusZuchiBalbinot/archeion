import { useEffect, type RefObject } from 'react';

import { KEY } from '@/constants/archeion';
import { useLatest } from '@/hooks/useLatest';

// What Tab stops on inside the panel.
const FOCUSABLE_SELECTOR = 'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"]), a[href]';

/**
 * Tab out of the panel's last control, or Shift+Tab out of its first, closes the menu and carries
 * on from the trigger, as if the panel sat right after it (it lives at the end of the page).
 */
export function usePanelTabOut(panelRef: RefObject<HTMLElement | null>, isOpen: boolean, onLeave: () => void): void {
	const onLeaveRef = useLatest(onLeave);

	useEffect(() => {
		const panel = panelRef.current;

		if (!isOpen || panel === null) {
			return;
		}

		function handleKeyDown(event: KeyboardEvent): void {
			const controls = Array.from(panel?.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR) ?? []);
			const isLeavingForward = event.key === KEY.tab && !event.shiftKey && document.activeElement === controls.at(-1);
			const isLeavingBack = event.key === KEY.tab && event.shiftKey && document.activeElement === controls[0];

			if (isLeavingBack) {
				event.preventDefault();
				onLeaveRef.current();

				return;
			}

			if (isLeavingForward) {
				// No preventDefault: from the trigger, the browser moves on to what follows it.
				onLeaveRef.current();
			}
		}

		panel.addEventListener('keydown', handleKeyDown);

		return () => panel.removeEventListener('keydown', handleKeyDown);
	}, [panelRef, isOpen, onLeaveRef]);
}
