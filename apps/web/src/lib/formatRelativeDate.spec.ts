import { describe, expect, it } from 'vitest';

import { formatRelativeDate } from './formatRelativeDate';

const NOW = new Date(2026, 9, 28, 15, 0);

function ago(minutes: number): Date {
	return new Date(NOW.getTime() - minutes * 60_000);
}

describe('formatRelativeDate', () => {
	it.each([
		[ago(0), 'agora'],
		[ago(5), 'há 5 minutos'],
		[ago(3 * 60), 'há 3 horas'],
		[new Date(2026, 9, 27, 9, 0), 'ontem'],
		[new Date(2026, 9, 24, 9, 0), 'há 4 dias'],
		[new Date(2026, 9, 12, 9, 0), '12 de out.'],
		[new Date(2025, 9, 12, 9, 0), '12 de out. de 2025'],
	])('says %s as %s', (date, expected) => {
		expect(formatRelativeDate(date, NOW, 'pt-BR')).toBe(expected);
	});

	it('counts days by the calendar once a day has passed', () => {
		const earlyMorning = new Date(2026, 9, 28, 3, 0);

		expect(formatRelativeDate(new Date(2026, 9, 27, 23, 30), earlyMorning, 'en')).toBe('3 hours ago');
		expect(formatRelativeDate(new Date(2026, 9, 27, 1, 0), earlyMorning, 'en')).toBe('yesterday');
		expect(formatRelativeDate(new Date(2026, 9, 26, 23, 30), earlyMorning, 'en')).toBe('2 days ago');
	});

	it('never says a clock a little ahead is in the future', () => {
		expect(formatRelativeDate(ago(-1), NOW, 'en')).toBe('now');
	});
});
