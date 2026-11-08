import { describe, expect, it } from 'vitest';

import type { DocumentEntry } from '@archeion/shared';

import { file, ROOT_FOLDER_ID } from '@/test/mockApi';

import { documentsCsv, type CsvHeaders } from './documentsCsv';

const HEADERS: CsvHeaders = {
	name: 'Nome',
	kind: 'Tipo',
	date: 'Data',
	due: 'Vencimento',
	amount: 'Valor',
	currency: 'Moeda',
	counterparty: 'De ou para',
	location: 'Local',
};

function entryOf(name: string, counterparty: string | null): DocumentEntry {
	return {
		item: {
			node: file('01900000-0000-7000-8000-0000000000e1', ROOT_FOLDER_ID, name, 10),
			location: { id: ROOT_FOLDER_ID, name: 'Casa', isRoot: false },
			sharedUntil: null,
		},
		fields: {
			documentKind: 'bill',
			amountCents: 51_234,
			currency: 'BRL',
			documentDate: '2026-10-05',
			dueDate: null,
			counterparty,
			extractedAt: '2026-10-31T12:00:00.000Z',
		},
	};
}

describe('documentsCsv', () => {
	it('writes a header and one quoted line per document, the amount in units', () => {
		const csv = documentsCsv([entryOf('luz.pdf', 'Enel')], HEADERS, () => 'Conta');

		expect(csv.startsWith('﻿"Nome","Tipo"')).toBe(true);
		expect(csv).toContain('"luz.pdf","Conta","2026-10-05","","512.34","BRL","Enel","Casa"');
	});

	it('keeps a cell that would run as a formula as text, and doubles quotes', () => {
		const csv = documentsCsv([entryOf('nota "final".pdf', '=HYPERLINK("x")')], HEADERS, () => 'Conta');

		expect(csv).toContain('"nota ""final"".pdf"');
		expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
	});
});
