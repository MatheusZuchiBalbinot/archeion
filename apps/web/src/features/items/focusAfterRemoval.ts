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
	const ids = Array.from(document.querySelectorAll<HTMLElement>(ITEM_SELECTOR), idOf);
	const index = ids.indexOf(idOf(item));
	const candidates = [idOf(item), ...ids.slice(index + 1), ...ids.slice(0, index).toReversed()];
	const observer = new MutationObserver(handleChange);
	const timer = window.setTimeout(() => observer.disconnect(), REMOVAL_WAIT_MS);

	observer.observe(document.body, { childList: true, subtree: true });

	function handleChange(): void {
		if (item?.isConnected === true) {
			return;
		}

		observer.disconnect();
		window.clearTimeout(timer);

		const isFocusLost = document.activeElement === null || document.activeElement === document.body;

		if (!isFocusLost) {
			return;
		}

		focusTargetOf(candidates)?.focus();
	}
}

function idOf(element: HTMLElement): string {
	return element.dataset['nodeId'] ?? '';
}

function focusTargetOf(candidates: ReadonlyArray<string>): HTMLElement | null {
	const names = candidates.map((id) => document.querySelector<HTMLElement>(`${ITEM_SELECTOR}[data-node-id="${CSS.escape(id)}"] ${NAME_SELECTOR}`));

	return names.find((name) => name !== null) ?? document.querySelector<HTMLElement>('main h1');
}
