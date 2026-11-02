import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { idsBetween, listKeyOf, listTargetIndex } from './listNavigation';

describe('listKeyOf', () => {
	it('reads j and k as down and up, and ignores other keys', () => {
		expect(listKeyOf('j')).toBe('ArrowDown');
		expect(listKeyOf('k')).toBe('ArrowUp');
		expect(listKeyOf('Home')).toBe('Home');
		expect(listKeyOf('a')).toBeNull();
	});
});

describe('listTargetIndex', () => {
	it('steps one item and stops at the ends', () => {
		expect(listTargetIndex('ArrowDown', 1, 3)).toBe(2);
		expect(listTargetIndex('ArrowDown', 2, 3)).toBe(2);
		expect(listTargetIndex('ArrowUp', 0, 3)).toBe(0);
		expect(listTargetIndex('Home', 2, 3)).toBe(0);
		expect(listTargetIndex('End', 0, 3)).toBe(2);
	});

	it('never leaves the list, whatever the key and the start', () => {
		const key = fc.constantFrom('ArrowDown' as const, 'ArrowUp' as const, 'Home' as const, 'End' as const);

		fc.assert(
			fc.property(key, fc.integer({ min: 1, max: 50 }), fc.nat(), (pressed, count, start) => {
				const target = listTargetIndex(pressed, start % count, count);

				expect(target).toBeGreaterThanOrEqual(0);
				expect(target).toBeLessThan(count);
			}),
		);
	});
});

describe('idsBetween', () => {
	const ids = ['a', 'b', 'c', 'd'];

	it('takes the run between two items, both included, in either direction', () => {
		expect(idsBetween(ids, 'b', 'd')).toEqual(['b', 'c', 'd']);
		expect(idsBetween(ids, 'd', 'b')).toEqual(['b', 'c', 'd']);
		expect(idsBetween(ids, 'c', 'c')).toEqual(['c']);
	});

	it('takes nothing when either item is gone from the list', () => {
		expect(idsBetween(ids, 'b', 'z')).toEqual([]);
	});
});
