import { describe, expect, it } from 'vitest';

import { API_PATHS, fillApiPath } from './apiPaths';

describe('fillApiPath', () => {
	it('replaces every parameter with its encoded value', () => {
		expect(fillApiPath(API_PATHS.folderChildren, { folderId: 'a/b c' })).toBe('/api/folders/a%2Fb%20c/children');
	});

	it('fails when a parameter is missing', () => {
		expect(() => fillApiPath(API_PATHS.node, {})).toThrow(/nodeId/);
	});
});
