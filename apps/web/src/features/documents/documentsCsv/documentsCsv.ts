import type { DocumentEntry, DocumentKind } from '@archeion/shared';

export type CsvHeaders = {
	readonly name: string;
	readonly kind: string;
	readonly date: string;
	readonly due: string;
	readonly amount: string;
	readonly currency: string;
	readonly counterparty: string;
	readonly location: string;
};

// A byte order mark, so a spreadsheet opens the accents as UTF-8.
const BOM = '﻿';
const CENTS_PER_UNIT = 100;
// A cell starting with one of these runs as a formula in a spreadsheet: it is kept as text.
const FORMULA_START = /^[=+\-@\t\r]/;

/**
 * The documents as a CSV file a spreadsheet opens: one line per document, the dates as ISO, the
 * amount as a plain number in the currency's units (a dot before the cents) beside its currency.
 * Every cell is quoted; a name read from a file never becomes a formula.
 */
export function documentsCsv(entries: ReadonlyArray<DocumentEntry>, headers: CsvHeaders, kindLabel: (kind: DocumentKind) => string): string {
	const header = [headers.name, headers.kind, headers.date, headers.due, headers.amount, headers.currency, headers.counterparty, headers.location];
	const lines = entries.map((entry) => {
		const { fields, item } = entry;

		return [
			item.node.name,
			kindLabel(fields.documentKind),
			fields.documentDate ?? '',
			fields.dueDate ?? '',
			fields.amountCents === null ? '' : (fields.amountCents / CENTS_PER_UNIT).toFixed(2),
			fields.currency ?? '',
			fields.counterparty ?? '',
			item.location.name,
		];
	});

	return BOM + [header, ...lines].map((cells) => cells.map(cellOf).join(',')).join('\r\n') + '\r\n';
}

function cellOf(value: string): string {
	const safe = FORMULA_START.test(value) ? `'${value}` : value;

	return `"${safe.replaceAll('"', '""')}"`;
}
