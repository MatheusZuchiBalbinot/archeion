import { KEY } from '@/constants/archeion';
import { assertUnreachable } from '@/lib/assertUnreachable';

// Moving through a list of items from the keyboard, and selecting a run of them.

export type ListKey = 'ArrowDown' | 'ArrowUp' | 'Home' | 'End';

const KEY_ALIASES: Readonly<Record<string, ListKey>> = {
	ArrowDown: 'ArrowDown',
	j: 'ArrowDown',
	ArrowUp: 'ArrowUp',
	k: 'ArrowUp',
	Home: 'Home',
	End: 'End',
};

/**
 * The list key a pressed key stands for (j and k as down and up, as in mail apps), or null.
 */
export function listKeyOf(key: string): ListKey | null {
	return KEY_ALIASES[key] ?? null;
}

/**
 * Where a list key moves from `index` in a list of `count` items: one step, or to an end. It stops
 * at the ends rather than wrapping around.
 */
export function listTargetIndex(key: ListKey, index: number, count: number): number {
	switch (key) {
		case KEY.arrowDown:
			return Math.min(index + 1, count - 1);
		case KEY.arrowUp:
			return Math.max(index - 1, 0);
		case KEY.home:
			return 0;
		case KEY.end:
			return count - 1;
		default:
			return assertUnreachable(key);
	}
}

/**
 * The ids from one item to another, both included, in the list's order whichever comes first:
 * what a shift-click selects. Empty when either is no longer listed.
 */
export function idsBetween(orderedIds: ReadonlyArray<string>, fromId: string, toId: string): ReadonlyArray<string> {
	const from = orderedIds.indexOf(fromId);
	const to = orderedIds.indexOf(toId);
	const isListed = from !== -1 && to !== -1;

	if (!isListed) {
		return [];
	}

	return orderedIds.slice(Math.min(from, to), Math.max(from, to) + 1);
}
