import type { ItemType } from '@archeion/shared';

// How many items of each kind a list holds over all of its pages, for the counts beside its filter.
export type ItemTypeCounts = Readonly<Record<ItemType, number>>;
