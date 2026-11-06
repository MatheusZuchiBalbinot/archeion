import { useEffect, type RefObject } from 'react';

import { NODE_KIND } from '@archeion/shared';

import { useShortcutsSettings } from '@/components/shortcuts/shortcutsContext';
import { KEY, VIEW_MODE } from '@/constants/archeion';
import type { DriveItem } from '@/features/items/driveItem';
import type { NodeActions } from '@/features/items/nodeActions';
import { listKeyOf, listTargetIndex } from '@/features/selection/domain/listNavigation/listNavigation';
import type { Selection } from '@/features/selection/useSelection';
import type { ViewMode } from '@/features/viewMode/viewMode';
import { useLatest } from '@/hooks/useLatest';

import { gridTarget } from './gridNavigation';

export type ListKeyboardInput = {
	readonly items: ReadonlyArray<DriveItem>;
	readonly actions: NodeActions;
	readonly selection: Selection | null;
	readonly layout: ViewMode;
	// Brings an item that is not drawn (a long list draws only what is near the screen) into view.
	readonly reveal: (nodeId: string) => void;
};

// The item under focus and what a key may do to it.
type KeyContext = {
	readonly event: KeyboardEvent;
	readonly item: DriveItem;
	// Where focus goes when the item leaves the list (Delete).
	readonly neighbour: HTMLElement | undefined;
	readonly input: ListKeyboardInput;
};

// What the keys reach: each item's element carries its id, and its name is the place focus goes.
const ITEM_SELECTOR = '[data-node-id]';
const NAME_SELECTOR = '[data-item-name]';
// Where keys belong to something else: typing, a menu, a select.
const OWN_KEYS_SELECTOR = 'input:not([type="checkbox"]), textarea, [data-menu-panel], [role="combobox"]';
// Frames to wait for a revealed item to be drawn before giving up on focusing it.
const REVEAL_FRAMES = 10;
// A key that types a letter (j, k, x): a single-key shortcut, off when the person turned them off.
const LETTER_KEY = /^[a-z]$/i;

/**
 * The keyboard on a list or grid of items, while focus is inside it: the arrows (or j and k) move
 * from item to item, Home and End to the ends; Space previews a file, Delete sends the item to the
 * trash (the toast can undo it), F2 renames it, x selects it, Ctrl+A selects them all. The keys only
 * act inside the list, so they never take over the rest of the page, and the letters follow the
 * setting that turns single-key shortcuts off (WCAG 2.1.4).
 */
export function useListKeyboard(containerRef: RefObject<HTMLElement | null>, input: ListKeyboardInput): void {
	const inputRef = useLatest(input);
	const { isEnabled: areLettersOn } = useShortcutsSettings();

	useEffect(() => {
		const container = containerRef.current;

		if (container === null) {
			return;
		}

		function handleKeyDown(event: KeyboardEvent): void {
			const current = inputRef.current;
			const isLetterTurnedOff = !areLettersOn && LETTER_KEY.test(event.key) && !hasModifier(event);
			const itemElement = isLetterTurnedOff ? null : pressedItemOf(event.target);

			if (itemElement === null || container === null) {
				return;
			}

			const item = current.items.find((candidate) => candidate.node.id === itemElement.dataset['nodeId']);

			if (item === undefined) {
				return;
			}

			const elements = Array.from(container.querySelectorAll<HTMLElement>(ITEM_SELECTOR));
			const index = elements.indexOf(itemElement);

			if (current.layout === VIEW_MODE.grid) {
				const moved = gridMoveTarget(event, elements, index);

				if (moved !== null) {
					event.preventDefault();
					focusName(moved);

					return;
				}
			}

			const listTargetId = current.layout === VIEW_MODE.list ? listMoveTarget(event, current.items, item) : null;

			if (listTargetId !== null) {
				event.preventDefault();
				focusItem(container, listTargetId, current.reveal);

				return;
			}

			const context: KeyContext = { event, item, neighbour: elements[index + 1] ?? elements[index - 1], input: current };

			act(context);
		}

		container.addEventListener('keydown', handleKeyDown);

		return () => container.removeEventListener('keydown', handleKeyDown);
	}, [containerRef, inputRef, areLettersOn]);
}

// The item a key was pressed on, or null when the key belongs to something else (typing, a menu).
function pressedItemOf(eventTarget: EventTarget | null): HTMLElement | null {
	const target = eventTarget instanceof Element ? eventTarget : null;
	const isOwnedElsewhere = target === null || target.closest(OWN_KEYS_SELECTOR) !== null;

	if (isOwnedElsewhere) {
		return null;
	}

	return target.closest<HTMLElement>(ITEM_SELECTOR);
}

// In a grid, the card a movement key leads to, or null when the key is not one.
function gridMoveTarget(event: KeyboardEvent, elements: ReadonlyArray<HTMLElement>, index: number): HTMLElement | null {
	return hasModifier(event) ? null : gridTarget(event.key, elements, index);
}

// In a list, the id of the item a movement key leads to, counted over every item and not only the
// rows drawn: End reaches the last item of a long list too.
function listMoveTarget(event: KeyboardEvent, items: ReadonlyArray<DriveItem>, item: DriveItem): string | null {
	const key = hasModifier(event) ? null : listKeyOf(event.key);

	if (key === null) {
		return null;
	}

	const ids = items.map((candidate) => candidate.node.id);

	return ids[listTargetIndex(key, ids.indexOf(item.node.id), ids.length)] ?? null;
}

function hasModifier(event: KeyboardEvent): boolean {
	return event.ctrlKey || event.metaKey || event.altKey;
}

// Focuses the item's name, revealing it first when the list has not drawn it; it is drawn within a
// few frames of scrolling to it.
function focusItem(container: HTMLElement, nodeId: string, reveal: (nodeId: string) => void): void {
	const element = itemElementOf(container, nodeId);

	if (element !== null) {
		focusName(element);

		return;
	}

	reveal(nodeId);
	focusWhenDrawn(container, nodeId, REVEAL_FRAMES);
}

function focusWhenDrawn(container: HTMLElement, nodeId: string, framesLeft: number): void {
	requestAnimationFrame(() => {
		const element = itemElementOf(container, nodeId);

		if (element !== null) {
			focusName(element);

			return;
		}

		if (framesLeft > 1) {
			focusWhenDrawn(container, nodeId, framesLeft - 1);
		}
	});
}

function itemElementOf(container: HTMLElement, nodeId: string): HTMLElement | null {
	const elements = Array.from(container.querySelectorAll<HTMLElement>(ITEM_SELECTOR));

	return elements.find((element) => element.dataset['nodeId'] === nodeId) ?? null;
}

function focusName(element: HTMLElement): void {
	element.querySelector<HTMLElement>(NAME_SELECTOR)?.focus();
}

// The keys that act on the item under focus.
function act({ event, item, neighbour, input }: KeyContext): void {
	const { node } = item;
	const isSelectAll = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === KEY.selectAll;

	if (isSelectAll && input.selection !== null) {
		event.preventDefault();
		input.selection.onSelectAll();

		return;
	}

	const hasModifier = event.ctrlKey || event.metaKey || event.altKey;

	if (hasModifier) {
		return;
	}

	if (event.key === KEY.space && node.kind === NODE_KIND.file) {
		event.preventDefault();
		input.actions.onOpen(node);

		return;
	}

	if (event.key === KEY.f2) {
		event.preventDefault();
		input.actions.onRename(node);

		return;
	}

	if (event.key === KEY.toggleSelection && input.selection !== null) {
		event.preventDefault();
		input.selection.onToggle(node);

		return;
	}

	if (event.key !== KEY.delete) {
		return;
	}

	event.preventDefault();

	// Focus goes to the neighbour first, so it is not lost with the row that leaves.
	if (neighbour !== undefined) {
		focusName(neighbour);
	}

	input.actions.onTrash(node);
}
