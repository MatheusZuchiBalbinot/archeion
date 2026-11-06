import type { DocumentKind, DocumentSort, UserId } from '@archeion/shared';

import { readPage, type LocatedPage, type PageRequest } from '../shared/locatedPage';
import { decodeDocumentCursor, encodeDocumentCursor } from './documentCursor';
import type { DocumentEntry, DocumentReads, DocumentSortKey } from './documentReads';

export type ListDocumentsInput = {
	readonly ownerId: UserId;
	readonly sort: DocumentSort;
	readonly kind: DocumentKind | null;
	readonly month: string | null;
	readonly minAmountCents: number | null;
	readonly cursor: string | undefined;
	readonly limit: number;
};

export type ListDocuments = (input: ListDocumentsInput) => Promise<LocatedPage<DocumentEntry>>;

// The owner's documents with fields read, filtered and sorted, a page at a time.
export function buildListDocuments(views: DocumentReads): ListDocuments {
	return async function listDocuments(input: ListDocumentsInput): Promise<LocatedPage<DocumentEntry>> {
		const { ownerId, sort, kind, month, minAmountCents } = input;
		const request: PageRequest<DocumentEntry, DocumentSortKey> = {
			cursor: input.cursor,
			limit: input.limit,
			decode: (cursor) => decodeDocumentCursor(cursor, sort),
			fetch: (after, limit) => views.listDocuments({ ownerId, sort, kind, month, minAmountCents, after, limit }),
			cursorOf: (last) => encodeDocumentCursor(sort, last.sortKey),
		};

		return readPage(request);
	};
}
