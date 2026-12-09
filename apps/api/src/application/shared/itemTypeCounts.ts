import type { ItemType } from '@archeion/shared';

// Over all of a list's pages, for the counts beside its filter.
export type ItemTypeCounts = Readonly<Record<ItemType, number>>;
