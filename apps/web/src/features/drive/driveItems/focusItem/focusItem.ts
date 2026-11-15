// An item of a list, and the name in it that takes the focus.
export const ITEM_SELECTOR = '[data-node-id]';
const NAME_SELECTOR = '[data-item-name]';
// How long to wait for the item to be drawn and to keep the focus before giving up. A time, not a
// count of frames: a slow phone or a busy machine takes more frames to draw a row scrolled to.
const SETTLE_TIMEOUT_MS = 1000;
// Frames the focus must stay on the item before the watch ends.
const SETTLED_FRAMES = 3;

type FocusWatch = {
	readonly deadline: number;
	readonly settledFrames: number;
	// Until the item first takes the focus, it is still on the item the key was pressed on.
	readonly hasFocused: boolean;
};

/**
 * Focuses the item's name, revealing it first when the list has not drawn it. A list drawn a window
 * at a time can draw the row anew as the scroll settles, which drops the focus to the page: until it
 * holds, the focus goes back to the item, unless the person moved it somewhere else meanwhile.
 */
export function focusItem(container: HTMLElement, nodeId: string, reveal: (nodeId: string) => void): void {
	const deadline = Date.now() + SETTLE_TIMEOUT_MS;
	const element = itemElementOf(container, nodeId);

	if (element === null) {
		reveal(nodeId);
		keepFocusOn(container, nodeId, { deadline, settledFrames: 0, hasFocused: false });

		return;
	}

	focusName(element);
	keepFocusOn(container, nodeId, { deadline, settledFrames: 0, hasFocused: true });
}

export function focusName(element: HTMLElement): void {
	nameOf(element)?.focus();
}

function keepFocusOn(container: HTMLElement, nodeId: string, watch: FocusWatch): void {
	requestAnimationFrame(() => {
		if (Date.now() >= watch.deadline) {
			return;
		}

		const name = nameOfItem(container, nodeId);

		if (name === null) {
			keepFocusOn(container, nodeId, watch);

			return;
		}

		if (document.activeElement === name) {
			const settledFrames = watch.settledFrames + 1;

			if (settledFrames < SETTLED_FRAMES) {
				keepFocusOn(container, nodeId, { ...watch, settledFrames });
			}

			return;
		}

		const isLost = document.activeElement === null || document.activeElement === document.body;
		const isMovedByPerson = watch.hasFocused && !isLost;

		if (isMovedByPerson) {
			return;
		}

		name.focus();
		keepFocusOn(container, nodeId, { ...watch, settledFrames: 0, hasFocused: true });
	});
}

function nameOfItem(container: HTMLElement, nodeId: string): HTMLElement | null {
	const element = itemElementOf(container, nodeId);

	return element === null ? null : nameOf(element);
}

function nameOf(element: HTMLElement): HTMLElement | null {
	return element.querySelector<HTMLElement>(NAME_SELECTOR);
}

function itemElementOf(container: HTMLElement, nodeId: string): HTMLElement | null {
	const elements = Array.from(container.querySelectorAll<HTMLElement>(ITEM_SELECTOR));

	return elements.find((element) => element.dataset['nodeId'] === nodeId) ?? null;
}
