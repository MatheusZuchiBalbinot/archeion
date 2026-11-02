import type { DocumentKind, DocumentSort, NodeId } from '@archeion/shared';

import type { LocatedEntry, ViewQuery } from '../shared/located';
import type { StoredFields } from './fileFieldsRepository';

// Where a document sits in its list: the sorted value as text (its date, or its amount in cents),
// then the id. A document without that value sorts last.
export type DocumentSortKey = {
	readonly value: string;
	readonly id: NodeId;
};

export type DocumentViewQuery = ViewQuery<DocumentSortKey> & {
	readonly sort: DocumentSort;
	readonly kind: DocumentKind | null;
	// "YYYY-MM": the month of the document's own date.
	readonly month: string | null;
	readonly minAmountCents: number | null;
};

// A file with the fields read from its current content.
export type DocumentEntry = LocatedEntry<DocumentSortKey> & {
	readonly fields: StoredFields;
};

export interface DocumentReads {
	// The owner's files with fields read from their current content, newest date or largest amount first.
	listDocuments(query: DocumentViewQuery): Promise<ReadonlyArray<DocumentEntry>>;
}
