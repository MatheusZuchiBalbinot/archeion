import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { nodeIdSchema } from '@archeion/shared';

import { InvalidCursorError } from '../../domain/errors';
import { decodeFolderCursor, encodeFolderCursor } from './folderCursor';

const sortKeyArbitrary = fc.record({ nameKey: fc.string({ unit: 'grapheme' }), id: fc.uuid().map((value) => nodeIdSchema.parse(value)) });

describe('folder cursor', () => {
	it('decodes back to the sort key it encoded', () => {
		fc.assert(
			fc.property(sortKeyArbitrary, (sortKey) => {
				expect(decodeFolderCursor(encodeFolderCursor(sortKey))).toEqual(sortKey);
			}),
		);
	});

	it('rejects anything it did not produce', () => {
		fc.assert(
			fc.property(fc.string(), (garbage) => {
				const decodeGarbage = (): unknown => decodeFolderCursor(garbage);

				expect(decodeGarbage).toThrow(InvalidCursorError);
			}),
		);
	});

	it('rejects a well-formed cursor whose id is not a uuid', () => {
		const forged = Buffer.from(JSON.stringify(['docs', 'not-a-uuid'])).toString('base64url');

		expect(() => decodeFolderCursor(forged)).toThrow(InvalidCursorError);
	});
});
