import type { ItemType, TrashPage, TrashSort } from '@archeion/shared';

import { listTrash } from '@/api/drive/trashApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { usePagedList, type PagedList } from '@/api/usePagedList';

export type TrashListing = PagedList<TrashPage>;

export type TrashFilters = {
	readonly text: string | null;
	readonly type: ItemType | null;
	readonly sort: TrashSort;
};

export function useTrashListing({ text, type, sort }: TrashFilters): TrashListing {
	return usePagedList({
		queryKey: QUERY_KEYS.trashList(text, sort, type),
		fetchPage: (cursor) => listTrash({ cursor, text, type, sort }),
	});
}
