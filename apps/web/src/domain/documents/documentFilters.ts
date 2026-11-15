import type { DocumentKind, DocumentSort } from '@archeion/shared';

// What the documents page narrows its list and its totals by.
export type DocumentFilters = {
	readonly sort: DocumentSort;
	readonly kind: DocumentKind | null;
	// "YYYY-MM".
	readonly month: string | null;
	readonly minAmountCents: number | null;
	readonly counterparty: string | null;
	// Only what falls due from today to so many days ahead.
	readonly dueWithinDays: number | null;
};
