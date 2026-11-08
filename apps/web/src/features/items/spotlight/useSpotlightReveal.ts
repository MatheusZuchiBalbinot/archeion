import { useEffect, type RefObject } from 'react';

import { spotlightTargetOf } from './spotlight/spotlight';
import { useSpotlight } from './spotlightContext';

type SpotlightRevealInput = {
	readonly containerRef: RefObject<HTMLElement | null>;
	readonly listedIds: ReadonlyArray<string>;
	// For a row a long list has not drawn yet: brings it to the screen.
	readonly revealRef: RefObject<((nodeId: string) => void) | null>;
};

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

/**
 * When the list holds the item to point out, lights it up and scrolls it to the middle of the
 * screen if it is not already in sight. Arriving on the page (Back, the way up, "Show in folder"),
 * the focus goes to it too, so the keyboard carries on from the item instead of the page's top.
 */
export function useSpotlightReveal({ containerRef, listedIds, revealRef }: SpotlightRevealInput): void {
	const { mark, light } = useSpotlight();

	useEffect(() => {
		const target = spotlightTargetOf(mark, new Set(listedIds), Date.now());

		if (target === null) {
			return;
		}

		light(target);
		bringIntoView(containerRef.current, target, revealRef.current);
		focusIfJustArrived(containerRef.current, target);
	}, [mark, listedIds, light, containerRef, revealRef]);
}

function bringIntoView(container: HTMLElement | null, id: string, reveal: ((nodeId: string) => void) | null): void {
	// Node ids are UUIDs, checked by the API's schema: nothing in them needs escaping.
	const element = container?.querySelector(`[data-node-id="${id}"]`) ?? null;

	if (element === null) {
		reveal?.(id);

		return;
	}

	if (isInSight(element)) {
		return;
	}

	const isReducedMotion = window.matchMedia(REDUCED_MOTION_QUERY).matches;

	element.scrollIntoView({ block: 'center', behavior: isReducedMotion ? 'auto' : 'smooth' });
}

function isInSight(element: Element): boolean {
	const { top, bottom } = element.getBoundingClientRect();

	return top >= 0 && bottom <= window.innerHeight;
}

// Only while the focus is where a navigation leaves it (the new page's heading, or nowhere): an item
// lit later, such as a file just uploaded, never takes the focus from what the person is doing.
function focusIfJustArrived(container: HTMLElement | null, id: string): void {
	const active = document.activeElement;
	const hasJustArrived = active === null || active === document.body || active instanceof HTMLHeadingElement;

	if (!hasJustArrived) {
		return;
	}

	container?.querySelector<HTMLElement>(`[data-node-id="${id}"] [data-item-name]`)?.focus({ preventScroll: true });
}
