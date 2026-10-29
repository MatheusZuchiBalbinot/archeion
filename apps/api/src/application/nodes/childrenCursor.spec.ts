import { describe, expect, it } from 'vitest';

import { nodeIdSchema } from '@archeion/shared';

import { InvalidCursorError } from '../../domain/errors';
import { decodeChildrenCursor, encodeChildrenCursor } from './childrenCursor';

const SORT_KEY = {
	kindOrder: 1,
	value: '2026-10-29 10:00:00.123456+00',
	nameKey: 'contrato.pdf',
	id: nodeIdSchema.parse('01900000-0000-7000-8000-000000000001'),
};
const BY_MODIFIED = { field: 'modified', direction: 'desc' } as const;

describe('children cursor', () => {
	it('reads back what it wrote, for the same order', () => {
		expect(decodeChildrenCursor(encodeChildrenCursor(BY_MODIFIED, SORT_KEY), BY_MODIFIED)).toEqual(SORT_KEY);
	});

	it('refuses a cursor made for another order', () => {
		const cursor = encodeChildrenCursor(BY_MODIFIED, SORT_KEY);

		expect(() => decodeChildrenCursor(cursor, { field: 'modified', direction: 'asc' })).toThrow(InvalidCursorError);
		expect(() => decodeChildrenCursor(cursor, { field: 'size', direction: 'desc' })).toThrow(InvalidCursorError);
	});

	it('refuses what it did not make', () => {
		expect(() => decodeChildrenCursor('nope', BY_MODIFIED)).toThrow(InvalidCursorError);
	});
});
