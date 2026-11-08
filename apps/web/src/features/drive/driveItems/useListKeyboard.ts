import { useEffect, type RefObject } from 'react';

import { NODE_KIND, type NodeDto } from '@archeion/shared';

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
	// Sends several items to the trash at once, with one toast: Delete on a list with a selection.
	readonly trashMany: (nodes: ReadonlyArray<NodeDto>) => void;
};

// The item under focus and what a key may do to it.
type KeyContext = {
	readonly event: KeyboardEvent;
	readonly item: DriveItem;
	// The items' elements in the order on screen, and where the focused one sits among them.
	readonly elements: ReadonlyArray<HTMLElement>;
	readonly index: number;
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
// Delete, and Backspace for keyboards without a separate Delete key, as file managers take both.
const TRASH_KEYS: ReadonlySet<string> = new Set([KEY.delete, KEY.backspace]);

/**
 * The keyboard on a list or grid of items, while focus is inside it: the arrows (or j and k) move
 * from item to item, Home and End to the ends; Space previews a file, Delete (or Backspace) sends
 * the selection to the trash, or the item when nothing is selected (the toast can undo it), F2 renames it, x selects it, Ctrl+A selects them all. The keys only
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

			const context: KeyContext = { event, item, elements, index, input: current };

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
function act(context: KeyContext): void {
	const { event, item, input } = context;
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

	if (!TRASH_KEYS.has(event.key)) {
		return;
	}

	event.preventDefault();
	trash(context);
}

// The selection goes when there is one, as in file managers; otherwise the item under focus. When
// the focused item leaves too, focus goes first to the nearest one that stays, so it is not lost.
function trash({ item, elements, index, input }: KeyContext): void {
	const selected = input.selection?.selected ?? [];
	const leaving = selected.length > 0 ? selected : [item.node];
	const leavingIds = new Set(leaving.map((node) => node.id));
	const staying = leavingIds.has(item.node.id) ? nearestStaying(elements, index, leavingIds) : undefined;

	if (staying !== undefined) {
		focusName(staying);
	}

	if (selected.length > 0) {
		input.trashMany(selected);

		return;
	}

	input.actions.onTrash(item.node);
}

function nearestStaying(elements: ReadonlyArray<HTMLElement>, index: number, leavingIds: ReadonlySet<string>): HTMLElement | undefined {
	const isStaying = (element: HTMLElement): boolean => !leavingIds.has(element.dataset['nodeId'] ?? '');
	const after = elements.slice(index + 1).find(isStaying);

	return after ?? elements.slice(0, index).findLast(isStaying);
}
