import type { LocatedNodePage } from '@archeion/shared';

import { usePagedList, type PagedList, type PagedListSource } from '@/api/usePagedList';

export type LocatedNodes = PagedList<LocatedNodePage>;

export type LocatedNodesSource = PagedListSource<LocatedNodePage>;

/** Favorites, recent, shared, search. */
export function useLocatedNodes(source: LocatedNodesSource): LocatedNodes {
	return usePagedList(source);
}
