import type { SortDirection, SortField } from '@archeion/shared';

export type ChildrenOrder = {
	readonly field: SortField;
	readonly direction: SortDirection;
};

// How a folder lists until the person picks otherwise, and how the tree and the move dialog list.
export const DEFAULT_ORDER: ChildrenOrder = { field: 'name', direction: 'asc' };

// The direction a field starts in when picked: names A to Z, dates and sizes largest first.
const FIRST_DIRECTION: Readonly<Record<SortField, SortDirection>> = { name: 'asc', modified: 'desc', size: 'desc' };

/**
 * The order after picking a field: the same field turns around, another starts in its usual direction.
 */
export function nextOrder(current: ChildrenOrder, field: SortField): ChildrenOrder {
	if (current.field !== field) {
		return { field, direction: FIRST_DIRECTION[field] };
	}

	return { field, direction: current.direction === 'asc' ? 'desc' : 'asc' };
}

export function isSameOrder(left: ChildrenOrder, right: ChildrenOrder): boolean {
	return left.field === right.field && left.direction === right.direction;
}
