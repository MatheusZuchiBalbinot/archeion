import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';

import type { ViewMode } from '@/components/layout/viewMode';
import { listKeyOf, listTargetIndex } from '@/domain/listNavigation';

import type { DriveItem } from './driveItem';
import type { NodeActions } from './nodeActions';
import type { Selection } from './useSelection';

export type ListKeyboardInput = {
	readonly items: ReadonlyArray<DriveItem>;
	readonly actions: NodeActions;
	readonly selection: Selection | null;
	readonly layout: ViewMode;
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
const NAME_SELECTOR = '.node-link';
// Where keys belong to something else: typing, a menu, a select.
const OWN_KEYS_SELECTOR = 'input:not([type="checkbox"]), textarea, .menu-panel, [role="combobox"]';

/**
 * The keyboard on a list or grid of items, while focus is inside it: the arrows (or j and k) move
 * from item to item, Home and End to the ends; Space previews a file, Delete sends the item to the
 * trash (the toast can undo it), F2 renames it, x selects it, Ctrl+A selects them all. The keys only
 * act inside the list, so they never take over the rest of the page (WCAG 2.1.4).
 */
export function useListKeyboard(containerRef: RefObject<HTMLElement | null>, input: ListKeyboardInput): void {
	const inputRef = useRef(input);

	// The latest items and actions without re-listening on every render.
	useLayoutEffect(() => {
		inputRef.current = input;
	}, [input]);

	useEffect(() => {
		const container = containerRef.current;

		if (container === null) {
			return;
		}

		function handleKeyDown(event: KeyboardEvent): void {
			const current = inputRef.current;
			const target = event.target instanceof Element ? event.target : null;
			const isOwnedElsewhere = target === null || target.closest(OWN_KEYS_SELECTOR) !== null;
			const itemElement = target?.closest<HTMLElement>(ITEM_SELECTOR) ?? null;

			if (isOwnedElsewhere || itemElement === null || container === null) {
				return;
			}

			const item = current.items.find((candidate) => candidate.node.id === itemElement.dataset['nodeId']);

			if (item === undefined) {
				return;
			}

			const elements = Array.from(container.querySelectorAll<HTMLElement>(ITEM_SELECTOR));
			const index = elements.indexOf(itemElement);
			const moved = moveTarget(event, elements, index, current.layout);

			if (moved !== null) {
				event.preventDefault();
				focusName(moved);

				return;
			}

			const context: KeyContext = { event, item, neighbour: elements[index + 1] ?? elements[index - 1], input: current };

			act(context);
		}

		container.addEventListener('keydown', handleKeyDown);

		return () => container.removeEventListener('keydown', handleKeyDown);
	}, [containerRef]);
}

// The element a movement key leads to, or null when the key is not one.
function moveTarget(event: KeyboardEvent, elements: ReadonlyArray<HTMLElement>, index: number, layout: ViewMode): HTMLElement | null {
	const hasModifier = event.ctrlKey || event.metaKey || event.altKey;

	if (hasModifier) {
		return null;
	}

	if (layout === 'grid') {
		return gridTarget(event.key, elements, index);
	}

	const key = listKeyOf(event.key);

	return key === null ? null : (elements[listTargetIndex(key, index, elements.length)] ?? null);
}

// In a grid, left and right are the neighbours in order; up and down are the cards above and below
// by where they sit on screen (the folders' and the files' grids can have different column counts).
function gridTarget(key: string, elements: ReadonlyArray<HTMLElement>, index: number): HTMLElement | null {
	const current = elements[index];

	if (current === undefined) {
		return null;
	}

	if (key === 'ArrowRight') {
		return elements[Math.min(index + 1, elements.length - 1)] ?? null;
	}

	if (key === 'ArrowLeft') {
		return elements[Math.max(index - 1, 0)] ?? null;
	}

	const listKey = listKeyOf(key);

	if (listKey === 'Home' || listKey === 'End') {
		return elements[listTargetIndex(listKey, index, elements.length)] ?? null;
	}

	if (listKey === null) {
		return null;
	}

	return verticalNeighbour(current, elements, listKey === 'ArrowDown' ? 'below' : 'above') ?? current;
}

// The nearest card in the next row below (or above), the one most in line with this card.
function verticalNeighbour(current: HTMLElement, elements: ReadonlyArray<HTMLElement>, direction: 'below' | 'above'): HTMLElement | null {
	const box = current.getBoundingClientRect();
	const centre = box.left + box.width / 2;
	const candidates = elements.filter((element) => isInDirection(element.getBoundingClientRect(), box, direction));

	if (candidates.length === 0) {
		return null;
	}

	const rowEdge = direction === 'below' ? Math.min(...candidates.map(topOf)) : Math.max(...candidates.map(topOf));
	const row = candidates.filter((element) => topOf(element) === rowEdge);

	return row.reduce((nearest, element) => (distanceTo(element, centre) < distanceTo(nearest, centre) ? element : nearest));
}

function isInDirection(candidate: DOMRect, from: DOMRect, direction: 'below' | 'above'): boolean {
	return direction === 'below' ? candidate.top >= from.bottom - 1 : candidate.bottom <= from.top + 1;
}

function topOf(element: HTMLElement): number {
	return element.getBoundingClientRect().top;
}

function distanceTo(element: HTMLElement, centre: number): number {
	const box = element.getBoundingClientRect();

	return Math.abs(box.left + box.width / 2 - centre);
}

function focusName(element: HTMLElement): void {
	element.querySelector<HTMLElement>(NAME_SELECTOR)?.focus();
}

// The keys that act on the item under focus.
function act({ event, item, neighbour, input }: KeyContext): void {
	const { node } = item;
	const isSelectAll = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a';

	if (isSelectAll && input.selection !== null) {
		event.preventDefault();
		input.selection.onSelectAll();

		return;
	}

	const hasModifier = event.ctrlKey || event.metaKey || event.altKey;

	if (hasModifier) {
		return;
	}

	if (event.key === ' ' && node.kind === 'file') {
		event.preventDefault();
		input.actions.onOpen(node);

		return;
	}

	if (event.key === 'F2') {
		event.preventDefault();
		input.actions.onRename(node);

		return;
	}

	if (event.key === 'x' && input.selection !== null) {
		event.preventDefault();
		input.selection.onToggle(node);

		return;
	}

	if (event.key !== 'Delete') {
		return;
	}

	event.preventDefault();

	// Focus goes to the neighbour first, so it is not lost with the row that leaves.
	if (neighbour !== undefined) {
		focusName(neighbour);
	}

	input.actions.onTrash(node);
}
