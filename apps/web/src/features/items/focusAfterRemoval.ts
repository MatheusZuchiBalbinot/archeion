// What a list's items carry: each item's element its id, and its name the place focus goes.
const ITEM_SELECTOR = '[data-node-id]';
const NAME_SELECTOR = '[data-item-name]';
// Long enough for the request and the list's refetch; past it the item stayed, as when the request failed.
const REMOVAL_WAIT_MS = 10_000;

/**
 * For an action that takes the focused item out of its list, as sending it to the trash: once the
 * item leaves the page and the focus falls to the document with it, the focus goes to the nearest
 * item that stays, the next one first, or to the page's heading when none does. Otherwise the
 * keyboard and a screen reader start over at the top of the page.
 */
export function keepFocusThroughRemoval(): void {
	const item = document.activeElement?.closest<HTMLElement>(ITEM_SELECTOR) ?? null;

	if (item === null) {
		return;
	}

	// By id, not element: the list may draw an item that stays in a new element.
	const ids = listedIds();
	const index = ids.indexOf(idOf(item));
	const candidates = [idOf(item), ...ids.slice(index + 1), ...ids.slice(0, index).toReversed()];

	watchUntil(() => !item.isConnected, handleRemoved);

	function handleRemoved(): void {
		if (isFocusLost()) {
			focusTargetOf(candidates)?.focus();
		}
	}
}

/**
 * The same for items acted on from outside the list, as the selection bar or the move dialog: the
 * focus is on a control that leaves with them or after them. Once some of the items left the page
 * and the focus is lost, it goes to the nearest item that stays, the one after the first of them
 * first, or to the page's heading.
 */
export function keepFocusThroughRemovalOf(nodeIds: ReadonlyArray<string>): void {
	const leaving = new Set(nodeIds);
	const ids = listedIds();
	const first = ids.findIndex((id) => leaving.has(id));

	if (first === -1) {
		return;
	}

	const listedLeaving = ids.filter((id) => leaving.has(id));
	const isStaying = (id: string): boolean => !leaving.has(id);
	const candidates = [...ids.slice(first + 1).filter(isStaying), ...ids.slice(0, first).toReversed()];

	watchUntil(hasLeftAndLostFocus, () => focusTargetOf(candidates)?.focus());

	// Either may come first: the bar hides once the selection clears, the items once the list refetches.
	function hasLeftAndLostFocus(): boolean {
		const hasSomeLeft = listedLeaving.some((id) => itemOf(id) === null);

		return hasSomeLeft && isFocusLost();
	}
}

function watchUntil(isDone: () => boolean, onDone: () => void): void {
	const observer = new MutationObserver(handleChange);
	const timer = window.setTimeout(() => observer.disconnect(), REMOVAL_WAIT_MS);

	observer.observe(document.body, { childList: true, subtree: true });

	function handleChange(): void {
		if (!isDone()) {
			return;
		}

		observer.disconnect();
		window.clearTimeout(timer);
		onDone();
	}
}

function listedIds(): Array<string> {
	return Array.from(document.querySelectorAll<HTMLElement>(ITEM_SELECTOR), idOf);
}

function idOf(element: HTMLElement): string {
	return element.dataset['nodeId'] ?? '';
}

function itemOf(id: string): HTMLElement | null {
	return document.querySelector<HTMLElement>(`${ITEM_SELECTOR}[data-node-id="${CSS.escape(id)}"]`);
}

function isFocusLost(): boolean {
	return document.activeElement === null || document.activeElement === document.body;
}

function focusTargetOf(candidates: ReadonlyArray<string>): HTMLElement | null {
	const names = candidates.map((id) => itemOf(id)?.querySelector<HTMLElement>(NAME_SELECTOR) ?? null);

	return names.find((name) => name !== null) ?? document.querySelector<HTMLElement>('main h1');
}
