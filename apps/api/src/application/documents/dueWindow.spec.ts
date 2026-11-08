import { describe, expect, it } from 'vitest';

import { dueWindowOf } from './dueWindow';

describe('dueWindowOf', () => {
	it('runs from today to so many days ahead, as calendar days', () => {
		expect(dueWindowOf(new Date('2026-11-07T22:30:00.000Z'), 30)).toEqual({ from: '2026-11-07', to: '2026-12-07' });
	});
});
