// An item of a list, and the name in it that takes the focus.
export const ITEM_SELECTOR = '[data-node-id]';
const NAME_SELECTOR = '[data-item-name]';
// How long to wait for a revealed item to be drawn before giving up on focusing it. A time, not a
// count of frames: a slow phone or a busy machine takes more frames to draw a row scrolled to.
const REVEAL_TIMEOUT_MS = 1000;

// Focuses the item's name, revealing it first when the list has not drawn it; it is drawn within a
// few frames of scrolling to it.
export function focusItem(container: HTMLElement, nodeId: string, reveal: (nodeId: string) => void): void {
	const element = itemElementOf(container, nodeId);

	if (element !== null) {
		focusName(element);

		return;
	}

	reveal(nodeId);
	focusWhenDrawn(container, nodeId, Date.now() + REVEAL_TIMEOUT_MS);
}

export function focusName(element: HTMLElement): void {
	element.querySelector<HTMLElement>(NAME_SELECTOR)?.focus();
}

function focusWhenDrawn(container: HTMLElement, nodeId: string, deadline: number): void {
	requestAnimationFrame(() => {
		const element = itemElementOf(container, nodeId);

		if (element !== null) {
			focusName(element);

			return;
		}

		if (Date.now() < deadline) {
			focusWhenDrawn(container, nodeId, deadline);
		}
	});
}

function itemElementOf(container: HTMLElement, nodeId: string): HTMLElement | null {
	const elements = Array.from(container.querySelectorAll<HTMLElement>(ITEM_SELECTOR));

	return elements.find((element) => element.dataset['nodeId'] === nodeId) ?? null;
}
