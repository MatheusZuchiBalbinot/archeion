import type { ItemType } from '@archeion/shared';

export type ChildrenFilter = {
	readonly text: string | null;
	readonly type: ItemType | null;
};

// The whole folder: how the tree, the move dialog and the folder recreation list.
export const NO_FILTER: ChildrenFilter = { text: null, type: null };

export function isFiltered(filter: ChildrenFilter): boolean {
	return filter.text !== null || filter.type !== null;
}
