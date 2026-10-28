import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { nodeIdSchema } from '@archeion/shared';

import { InvalidCursorError } from '../../domain/errors';
import { decodeNodeCursor, encodeNodeCursor } from './nodeCursor';

const sortKeyArbitrary = fc.record({
	kindOrder: fc.constantFrom(0, 1),
	nameKey: fc.string({ unit: 'grapheme' }),
	id: fc.uuid().map((value) => nodeIdSchema.parse(value)),
});

describe('node cursor', () => {
	it('decodes back to the sort key it encoded', () => {
		fc.assert(
			fc.property(sortKeyArbitrary, (sortKey) => {
				expect(decodeNodeCursor(encodeNodeCursor(sortKey))).toEqual(sortKey);
			}),
		);
	});

	it('rejects anything it did not produce', () => {
		fc.assert(
			fc.property(fc.string(), (garbage) => {
				const decodeGarbage = (): unknown => decodeNodeCursor(garbage);

				expect(decodeGarbage).toThrow(InvalidCursorError);
			}),
		);
	});

	it('rejects a well-formed cursor whose id is not a uuid', () => {
		const forged = Buffer.from(JSON.stringify([0, 'docs', 'not-a-uuid'])).toString('base64url');

		expect(() => decodeNodeCursor(forged)).toThrow(InvalidCursorError);
	});
});
