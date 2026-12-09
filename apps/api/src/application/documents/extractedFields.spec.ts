import { describe, expect, it } from 'vitest';

import { parseExtractedFields } from './extractedFields';

describe('parseExtractedFields', () => {
	it('reads the object in the answer, the amount in cents', () => {
		const answer =
			'Here it is:\n```json\n{"documentKind":"bill","amount":512.345,"currency":"BRL","documentDate":"2026-10-05","dueDate":"2026-10-20","counterparty":" Enel "}\n```';

		expect(parseExtractedFields(answer)).toEqual({
			documentKind: 'bill',
			amountCents: 51_235,
			currency: 'BRL',
			documentDate: '2026-10-05',
			dueDate: '2026-10-20',
			counterparty: 'Enel',
		});
	});

	it('turns a field it cannot trust into "not said", and an unknown kind into "other"', () => {
		const answer =
			'{"documentKind":"poem","amount":-3,"currency":"reais","documentDate":"5 de outubro","dueDate":null,"counterparty":""}';

		expect(parseExtractedFields(answer)).toEqual({
			documentKind: 'other',
			amountCents: null,
			currency: null,
			documentDate: null,
			dueDate: null,
			counterparty: null,
		});
	});

	it('gives nothing for an answer without an object', () => {
		expect(parseExtractedFields('I cannot read this document.')).toBeNull();
		expect(parseExtractedFields('{ not json }')).toBeNull();
	});
});
