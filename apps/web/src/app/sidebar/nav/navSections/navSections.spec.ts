import { describe, expect, it } from 'vitest';

import { entriesShown, parseCollapsedSections, shelfOf } from './navSections';

const ENTRIES = Array.from({ length: 8 }, (_, index) => ({ id: `e${String(index)}` }));
const LIMIT = 5;

describe('parseCollapsedSections', () => {
	it('keeps the known sections of a stored list, and reads anything else as none', () => {
		expect([...parseCollapsedSections('["tools","library","x"]')]).toEqual(['tools']);
		expect(parseCollapsedSections('{"tools":true}').size).toBe(0);
		expect(parseCollapsedSections('not json').size).toBe(0);
		expect(parseCollapsedSections(null).size).toBe(0);
	});
});

describe('entriesShown', () => {
	it('lists everything open, and only the current page folded', () => {
		const entries = ['assistant', 'rules', 'documents'];

		expect(entriesShown(entries, false, (entry) => entry === 'rules')).toEqual(entries);
		expect(entriesShown(entries, true, (entry) => entry === 'rules')).toEqual(['rules']);
		expect(entriesShown(entries, true, () => false)).toEqual([]);
	});
});

describe('shelfOf', () => {
	it('shows the first few, or all of them when asked', () => {
		expect(shelfOf({ entries: ENTRIES, limit: LIMIT, keptIds: new Set(), isShowingAll: false })).toHaveLength(LIMIT);
		expect(shelfOf({ entries: ENTRIES, limit: LIMIT, keptIds: new Set(), isShowingAll: true })).toHaveLength(
			ENTRIES.length,
		);
	});

	it('keeps the entries on the way to the open page in sight, in their order', () => {
		const shown = shelfOf({ entries: ENTRIES, limit: LIMIT, keptIds: new Set(['e7', 'e6']), isShowingAll: false });

		expect(shown.map((entry) => entry.id)).toEqual(['e0', 'e1', 'e2', 'e3', 'e4', 'e6', 'e7']);
		expect(shelfOf({ entries: ENTRIES, limit: LIMIT, keptIds: new Set(['e2']), isShowingAll: false })).toHaveLength(
			LIMIT,
		);
	});
});
