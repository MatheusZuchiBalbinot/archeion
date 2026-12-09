import { describe, expect, it } from 'vitest';

import { nodeIdSchema } from '@archeion/shared';

import { InvalidCursorError } from '../../domain/errors';
import { decodeTimeCursor, encodeTimeCursor } from './timeCursor';

describe('time cursor', () => {
	it('reads back what it wrote, microseconds included', () => {
		const sortKey = {
			at: '2026-10-29 10:00:00.123456+00',
			id: nodeIdSchema.parse('01900000-0000-7000-8000-000000000001'),
		};

		expect(decodeTimeCursor(encodeTimeCursor(sortKey))).toEqual(sortKey);
	});

	it.each([
		'nope',
		Buffer.from('[1,2]').toString('base64url'),
		Buffer.from('["ontem","x"]').toString('base64url'),
		Buffer.from('["2026-10-29T10:00:00.123Z","01900000-0000-7000-8000-000000000001"]').toString('base64url'),
	])('refuses %s', (cursor) => {
		expect(() => decodeTimeCursor(cursor)).toThrow(InvalidCursorError);
	});
});
