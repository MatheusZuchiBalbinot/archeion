import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { chunksOf } from './chunksOf';

describe('chunksOf', () => {
	it('splits into runs of the size, the last one shorter', () => {
		expect(chunksOf([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
	});

	it('gives nothing for nothing', () => {
		expect(chunksOf([], 3)).toEqual([]);
	});

	it('keeps every item, in order, in runs no longer than the size', () => {
		fc.assert(
			fc.property(fc.array(fc.integer()), fc.integer({ min: 1, max: 10 }), (items, size) => {
				const chunks = chunksOf(items, size);

				return (
					chunks.flat().join() === items.join() && chunks.every((chunk) => chunk.length > 0 && chunk.length <= size)
				);
			}),
		);
	});
});
