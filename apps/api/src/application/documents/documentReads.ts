import type { DocumentKind, DocumentSort, NodeId, UserId } from '@archeion/shared';

import type { LocatedEntry, ViewQuery } from '../shared/located';
import type { StoredFields } from './fileFieldsRepository';

// Where a document sits in its list: the sorted value as text (its date, or its amount in cents),
// then the id. A document without that value sorts last.
export type DocumentSortKey = {
	readonly value: string;
	readonly id: NodeId;
};

// The days a due date falls between, both included ("YYYY-MM-DD").
export type DueWindow = { readonly from: string; readonly to: string };

// What narrows the documents, for a page of them as for their summary.
export type DocumentFilterQuery = {
	readonly ownerId: UserId;
	readonly kind: DocumentKind | null;
	// "YYYY-MM": the month of the document's own date.
	readonly month: string | null;
	readonly minAmountCents: number | null;
	// Compared without accents or case.
	readonly counterparty: string | null;
	readonly dueBetween: DueWindow | null;
};

export type DocumentViewQuery = ViewQuery<DocumentSortKey> & DocumentFilterQuery & { readonly sort: DocumentSort };

export type AmountInCurrency = { readonly currency: string; readonly amountCents: number };

export type DocumentTotals = {
	readonly count: number;
	readonly totals: ReadonlyArray<AmountInCurrency>;
};

export type MonthSpending = AmountInCurrency & { readonly month: string };

// A file with the fields read from its current content.
export type DocumentEntry = LocatedEntry<DocumentSortKey> & {
	readonly fields: StoredFields;
};

export interface DocumentReads {
	// The owner's files with fields read from their current content, newest date or largest amount first.
	listDocuments(query: DocumentViewQuery): Promise<ReadonlyArray<DocumentEntry>>;
	// How many the filters keep, and their amounts summed per currency.
	totalDocuments(query: DocumentFilterQuery): Promise<DocumentTotals>;
	// What the spending kinds add up to per month and currency, from a day on, oldest month first.
	spendingByMonth(ownerId: UserId, since: string): Promise<ReadonlyArray<MonthSpending>>;
}
