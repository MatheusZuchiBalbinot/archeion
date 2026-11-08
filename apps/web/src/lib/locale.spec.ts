import { describe, expect, it } from 'vitest';

import { dateTimeFormat, numberFormat, relativeTimeFormat } from './locale';

const SHORT_DATE: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' };
const PERCENT: Intl.NumberFormatOptions = { style: 'percent' };

describe('cached formats', () => {
	// Building one loads the locale's data; a list asks for the same few on every row.
	it('gives the same format back for the same locale and style', () => {
		expect(dateTimeFormat('pt-BR', SHORT_DATE)).toBe(dateTimeFormat('pt-BR', SHORT_DATE));
		expect(numberFormat('en', PERCENT)).toBe(numberFormat('en', PERCENT));
		expect(relativeTimeFormat('en', { numeric: 'auto' })).toBe(relativeTimeFormat('en', { numeric: 'auto' }));
	});

	it('keeps the locales apart', () => {
		const date = new Date(Date.UTC(2026, 9, 12, 12));

		expect(dateTimeFormat('pt-BR', SHORT_DATE).format(date)).not.toBe(dateTimeFormat('en', SHORT_DATE).format(date));
		expect(numberFormat('pt-BR', PERCENT)).not.toBe(numberFormat('en', PERCENT));
	});
});
