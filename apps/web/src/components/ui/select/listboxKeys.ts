import { KEY } from '@/constants/archeion';

// Where a key opens the list, or null for a key that leaves it closed.
export function openingIndexOf(key: string, selected: number, count: number): number | null {
	switch (key) {
		case KEY.arrowDown:
		case KEY.arrowUp:
		case KEY.enter:
		case KEY.space:
			return selected;
		case KEY.home:
			return 0;
		case KEY.end:
			return count - 1;
		default:
			return null;
	}
}

// Where a key moves inside the open list, without wrapping, or null for other keys.
export function movedIndexOf(key: string, current: number, count: number): number | null {
	switch (key) {
		case KEY.arrowDown:
			return Math.min(current + 1, count - 1);
		case KEY.arrowUp:
			return Math.max(current - 1, 0);
		case KEY.home:
			return 0;
		case KEY.end:
			return count - 1;
		default:
			return null;
	}
}
