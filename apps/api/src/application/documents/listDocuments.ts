import type { DocumentKind, DocumentSort, UserId } from '@archeion/shared';

import type { Clock } from '../shared/clock';
import { readPage, type LocatedPage } from '../shared/locatedPage';
import { decodeDocumentCursor, encodeDocumentCursor } from './documentCursor';
import type { DocumentEntry, DocumentFilterQuery, DocumentReads } from './documentReads';
import { dueWindowOf } from './dueWindow';

export type ListDocumentsInput = {
	readonly ownerId: UserId;
	readonly sort: DocumentSort;
	readonly kind: DocumentKind | null;
	readonly month: string | null;
	readonly minAmountCents: number | null;
	readonly counterparty: string | null;
	readonly dueWithinDays: number | null;
	readonly cursor: string | null;
	readonly limit: number;
};

export type DocumentFilterInput = Omit<ListDocumentsInput, 'sort' | 'cursor' | 'limit'>;

export type ListDocumentsDependencies = {
	readonly views: DocumentReads;
	readonly clock: Clock;
};

export type ListDocuments = (input: ListDocumentsInput) => Promise<LocatedPage<DocumentEntry>>;

export function buildListDocuments({ views, clock }: ListDocumentsDependencies): ListDocuments {
	return async function listDocuments(input: ListDocumentsInput): Promise<LocatedPage<DocumentEntry>> {
		const { sort } = input;
		const filters = filterQueryOf(input, clock());

		return readPage({
			cursor: input.cursor,
			limit: input.limit,
			decode: (cursor) => decodeDocumentCursor(cursor, sort),
			fetch: (after, limit) => views.listDocuments({ ...filters, sort, after, limit }),
			cursorOf: (last) => encodeDocumentCursor(sort, last.sortKey),
		});
	};
}

/** A window of days for "falls due soon", counted from now. */
export function filterQueryOf(input: DocumentFilterInput, now: Date): DocumentFilterQuery {
	const { ownerId, kind, month, minAmountCents, counterparty, dueWithinDays } = input;

	return {
		ownerId,
		kind,
		month,
		minAmountCents,
		counterparty,
		dueBetween: dueWithinDays === null ? null : dueWindowOf(now, dueWithinDays),
	};
}
