import { describe, expect, it } from 'vitest';

import { entriesShown, parseCollapsedSections } from './navSections';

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
