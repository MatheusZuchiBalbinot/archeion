import { describe, expect, it } from 'vitest';

import { allowanceLevelOf } from './allowanceLevel';

describe('allowanceLevelOf', () => {
	it('warns from 80% of the day’s requests, and says when they are all spent', () => {
		expect(allowanceLevelOf(0, 100)).toBe('plenty');
		expect(allowanceLevelOf(79, 100)).toBe('plenty');
		expect(allowanceLevelOf(80, 100)).toBe('nearlySpent');
		expect(allowanceLevelOf(99, 100)).toBe('nearlySpent');
		expect(allowanceLevelOf(100, 100)).toBe('spent');
	});
});
