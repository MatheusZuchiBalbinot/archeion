import { describe, expect, it } from 'vitest';

import { fromLocalMinute, toLocalMinute } from './rewindMoment';

describe('rewindMoment', () => {
	it('goes to the field and back without moving the moment', () => {
		const moment = new Date('2026-10-30T14:25:00.000Z');

		expect(fromLocalMinute(toLocalMinute(moment))).toBe(moment.toISOString());
	});

	it('gives nothing for an empty or broken field', () => {
		expect(fromLocalMinute('')).toBeNull();
		expect(fromLocalMinute('ontem')).toBeNull();
	});
});
