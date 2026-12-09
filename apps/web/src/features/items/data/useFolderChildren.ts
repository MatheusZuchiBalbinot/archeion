import type { NodeId, NodePage } from '@archeion/shared';

import { listFolderChildren } from '@/api/drive/foldersApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { usePagedList, type PagedList } from '@/api/usePagedList';
import type { ChildrenFilter } from '@/domain/folders/childrenFilter';
import type { ChildrenOrder } from '@/domain/folders/childrenOrder';

export type FolderChildren = PagedList<NodePage>;

export function useFolderChildren(folderId: NodeId, order: ChildrenOrder, filter: ChildrenFilter): FolderChildren {
	return usePagedList({
		queryKey: QUERY_KEYS.folderChildren(folderId, order, filter),
		fetchPage: (cursor) => listFolderChildren(folderId, order, filter, cursor),
		// A new order or filter of the same folder keeps the current list on screen instead of a blank "Loading";
		// another folder (the move dialog walking the tree) starts empty.
		keepsPrevious: (previousKey) => previousKey[1] === folderId,
	});
}

/** By folder id, over every page loaded. */
export function childCountsOf(pages: ReadonlyArray<NodePage>): ReadonlyMap<string, number> {
	return new Map(pages.flatMap((page) => Object.entries(page.childCounts)));
}
