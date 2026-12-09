import { describe, expect, it } from 'vitest';

import { contentKindOf, READABLE_CONTENT_TYPES } from './readableContent';

describe('readable content', () => {
	it('knows how to read each kind it lists, and nothing else', () => {
		expect(contentKindOf('application/pdf')).toBe('pdf');
		expect(contentKindOf('text/markdown; charset=utf-8')).toBe('text');
		expect(contentKindOf('application/vnd.openxmlformats-officedocument.wordprocessingml.document')).toBe(
			'wordDocument',
		);
		expect(contentKindOf('image/jpeg')).toBe('photo');
		expect(contentKindOf('application/zip')).toBeNull();
		expect(contentKindOf('image/gif')).toBeNull();
		expect(contentKindOf('application/json; charset=utf-8')).toBe('text');
		expect(contentKindOf('audio/mpeg')).toBeNull();
		expect(READABLE_CONTENT_TYPES).toHaveLength(11);
	});
});
