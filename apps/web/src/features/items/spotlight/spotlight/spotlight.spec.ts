import { describe, expect, it } from 'vitest';

import { SPOTLIGHT_MARK_TTL_MS, spotlightTargetOf, type SpotlightMark } from './spotlight';

const MARKED_AT = 1_000;

describe('spotlightTargetOf', () => {
	const mark: SpotlightMark = { candidateIds: ['child', 'parent', 'root'], markedAt: MARKED_AT, isLeftBehind: false };

	it('points out the nearest candidate the list holds', () => {
		expect(spotlightTargetOf(mark, new Set(['parent', 'child', 'other']), MARKED_AT)).toBe('child');
		expect(spotlightTargetOf(mark, new Set(['parent', 'other']), MARKED_AT)).toBe('parent');
	});

	it('points out nothing when the list holds no candidate', () => {
		expect(spotlightTargetOf(mark, new Set(['other']), MARKED_AT)).toBeNull();
	});

	it('points out nothing without a mark', () => {
		expect(spotlightTargetOf(null, new Set(['child']), MARKED_AT)).toBeNull();
	});

	it('lets a mark go stale', () => {
		expect(spotlightTargetOf(mark, new Set(['child']), MARKED_AT + SPOTLIGHT_MARK_TTL_MS)).toBe('child');
		expect(spotlightTargetOf(mark, new Set(['child']), MARKED_AT + SPOTLIGHT_MARK_TTL_MS + 1)).toBeNull();
	});
});
