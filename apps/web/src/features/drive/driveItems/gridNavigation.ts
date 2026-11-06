import { KEY, VERTICAL_SIDE } from '@/constants/archeion';
import { listKeyOf, listTargetIndex } from '@/features/selection/domain/listNavigation/listNavigation';

// In a grid, left and right are the neighbours in order; up and down are the cards above and below
// by where they sit on screen (the folders' and the files' grids can have different column counts).
export function gridTarget(key: string, elements: ReadonlyArray<HTMLElement>, index: number): HTMLElement | null {
	const current = elements[index];

	if (current === undefined) {
		return null;
	}

	if (key === KEY.arrowRight) {
		return elements[Math.min(index + 1, elements.length - 1)] ?? null;
	}

	if (key === KEY.arrowLeft) {
		return elements[Math.max(index - 1, 0)] ?? null;
	}

	const listKey = listKeyOf(key);

	if (listKey === KEY.home || listKey === KEY.end) {
		return elements[listTargetIndex(listKey, index, elements.length)] ?? null;
	}

	if (listKey === null) {
		return null;
	}

	return verticalNeighbour(current, elements, listKey === KEY.arrowDown ? 'below' : 'above') ?? current;
}

// The nearest card in the next row below (or above), the one most in line with this card.
function verticalNeighbour(current: HTMLElement, elements: ReadonlyArray<HTMLElement>, direction: 'below' | 'above'): HTMLElement | null {
	const box = current.getBoundingClientRect();
	const centre = box.left + box.width / 2;
	const candidates = elements.filter((element) => isInDirection(element.getBoundingClientRect(), box, direction));

	if (candidates.length === 0) {
		return null;
	}

	const rowEdge = direction === VERTICAL_SIDE.below ? Math.min(...candidates.map(topOf)) : Math.max(...candidates.map(topOf));
	const row = candidates.filter((element) => topOf(element) === rowEdge);

	return row.reduce((nearest, element) => (distanceTo(element, centre) < distanceTo(nearest, centre) ? element : nearest));
}

function isInDirection(candidate: DOMRect, from: DOMRect, direction: 'below' | 'above'): boolean {
	return direction === VERTICAL_SIDE.below ? candidate.top >= from.bottom - 1 : candidate.bottom <= from.top + 1;
}

function topOf(element: HTMLElement): number {
	return element.getBoundingClientRect().top;
}

function distanceTo(element: HTMLElement, centre: number): number {
	const box = element.getBoundingClientRect();

	return Math.abs(box.left + box.width / 2 - centre);
}
