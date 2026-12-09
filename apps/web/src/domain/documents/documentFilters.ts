import type { DocumentKind, DocumentSort } from '@archeion/shared';

export type DocumentFilters = {
	readonly sort: DocumentSort;
	readonly kind: DocumentKind | null;
	// "YYYY-MM".
	readonly month: string | null;
	readonly minAmountCents: number | null;
	readonly counterparty: string | null;
	readonly dueWithinDays: number | null;
};
