import { describe, expect, it } from 'vitest';

import { nodeIdSchema } from '@archeion/shared';

import { QUERY_KEYS } from './queryKeys';

// The file as text, read the way the architecture tests read the sources.
const [queryKeysSource = ''] = Object.values(
	import.meta.glob<string>('./queryKeys.ts', { query: '?raw', import: 'default', eager: true }),
);
const NODE_ID = nodeIdSchema.parse('01900000-0000-7000-8000-000000000001');

describe('QUERY_KEYS', () => {
	it('keeps the reads of the whole drive out of the folders family, which every change refreshes', () => {
		expect(QUERY_KEYS.storage[0]).not.toBe(QUERY_KEYS.folders[0]);
		expect(QUERY_KEYS.nodeDetails(NODE_ID)[0]).not.toBe(QUERY_KEYS.folders[0]);
	});

	it('gives a folder listing a key under its folder alone, for a refresh of that listing only', () => {
		const listing = QUERY_KEYS.folderChildren(NODE_ID, { field: 'name', direction: 'asc' }, { text: '', type: null });

		expect(listing.slice(0, QUERY_KEYS.folderListings(NODE_ID).length)).toEqual([
			...QUERY_KEYS.folderListings(NODE_ID),
		]);
	});

	it('depends on no data client: the keys are below them', () => {
		expect(queryKeysSource).not.toMatch(/from '@\/api\//);
	});
});
