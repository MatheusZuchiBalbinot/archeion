import { describe, expect, it } from 'vitest';

import { NAV_COLLECTIONS_SHOWN, navCollectionsShown } from './navCollections';

const COLLECTIONS = Array.from({ length: 8 }, (_, index) => ({ id: `c${String(index)}` }));

describe('navCollectionsShown', () => {
	it('shows the first few, or all of them when asked', () => {
		expect(navCollectionsShown(COLLECTIONS, null, false)).toHaveLength(NAV_COLLECTIONS_SHOWN);
		expect(navCollectionsShown(COLLECTIONS, null, true)).toHaveLength(COLLECTIONS.length);
	});

	it('keeps the open collection in sight when it is further down', () => {
		expect(navCollectionsShown(COLLECTIONS, 'c7', false).map((collection) => collection.id)).toEqual(['c0', 'c1', 'c2', 'c3', 'c4', 'c7']);
		expect(navCollectionsShown(COLLECTIONS, 'c2', false)).toHaveLength(NAV_COLLECTIONS_SHOWN);
	});
});
