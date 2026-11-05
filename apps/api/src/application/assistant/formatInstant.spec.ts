import { describe, expect, it } from 'vitest';

import { formatInstant, knownTimeZoneOr } from './formatInstant';

describe('knownTimeZoneOr', () => {
	it('keeps a zone the runtime knows and falls back for one it does not', () => {
		expect(knownTimeZoneOr('America/Sao_Paulo', 'UTC')).toBe('America/Sao_Paulo');
		expect(knownTimeZoneOr('Terra/Media', 'UTC')).toBe('UTC');
	});
});

describe('formatInstant', () => {
	it('writes the wall-clock time of the zone', () => {
		const instant = new Date('2026-11-05T01:00:00Z');

		expect(formatInstant(instant, 'America/Sao_Paulo')).toBe('2026-11-04 22:00');
		expect(formatInstant(instant, 'UTC')).toBe('2026-11-05 01:00');
	});
});
