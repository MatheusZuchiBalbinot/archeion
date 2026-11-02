import type { DocumentKind, DocumentSort, UserId } from '@archeion/shared';

import { toLocatedPage, type LocatedPage } from '../shared/locatedPage';
import { decodeDocumentCursor, encodeDocumentCursor } from './documentCursor';
import type { DocumentEntry, DocumentReads } from './documentReads';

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
		const after = input.cursor === undefined ? null : decodeDocumentCursor(input.cursor, input.sort);
		const { ownerId, sort, kind, month, minAmountCents, limit } = input;
		const entries = await views.listDocuments({ ownerId, sort, kind, month, minAmountCents, after, limit: limit + 1 });

		return toLocatedPage(entries, limit, (sortKey) => encodeDocumentCursor(sort, sortKey));
	};
}
