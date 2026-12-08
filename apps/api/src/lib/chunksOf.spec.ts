import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { chunksOf } from './chunksOf';

describe('chunksOf', () => {
	it('keeps every item, in order, in runs no longer than the size', () => {
		fc.assert(
			fc.property(fc.array(fc.integer()), fc.integer({ min: 1, max: 10 }), (items, size) => {
				const chunks = chunksOf(items, size);

				expect(chunks.flat()).toEqual(items);
				expect(chunks.every((chunk) => chunk.length > 0 && chunk.length <= size)).toBe(true);
			}),
		);
	});
});
