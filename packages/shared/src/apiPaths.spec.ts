import { describe, expect, it } from 'vitest';

import { API_PATHS, fillPath } from './apiPaths';

describe('fillPath', () => {
	it('replaces every parameter with its encoded value', () => {
		expect(fillPath(API_PATHS.folderChildren, { folderId: 'a/b c' })).toBe('/api/folders/a%2Fb%20c/children');
	});

	it('fills a pattern with several parameters', () => {
		expect(fillPath(API_PATHS.fileVersion, { fileId: 'f', versionId: 'v' })).toBe('/api/files/f/versions/v');
	});

	it('fails when a parameter is missing, even past the compiler (a pattern known only as a string)', () => {
		const pattern: string = API_PATHS.node;

		expect(() => fillPath(pattern, {})).toThrow(/nodeId/);
	});
});
