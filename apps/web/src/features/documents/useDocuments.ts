import type { DocumentPage } from '@archeion/shared';

import { listDocuments } from '@/api/drive/documentsApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { usePagedList, type PagedList } from '@/api/usePagedList';
import type { DocumentFilters } from '@/domain/documents/documentFilters';

export type Documents = PagedList<DocumentPage>;

/** Under the `folders` key: reading a document's fields, or trashing it, refreshes the list. */
export function useDocuments(filters: DocumentFilters): Documents {
	return usePagedList({
		queryKey: QUERY_KEYS.documents(filters),
		fetchPage: (cursor) => listDocuments(filters, cursor),
	});
}
