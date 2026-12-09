import type { PhotoPage } from '@archeion/shared';

import { listPhotos } from '@/api/drive/viewsApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { usePagedList, type PagedList } from '@/api/usePagedList';

export type Photos = PagedList<PhotoPage>;

/** Under the `folders` key: an upload or a move shows here too. */
export function usePhotos(): Photos {
	return usePagedList({ queryKey: QUERY_KEYS.photos, fetchPage: listPhotos });
}
