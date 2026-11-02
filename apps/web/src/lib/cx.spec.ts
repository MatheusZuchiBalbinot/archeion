import { describe, expect, it } from 'vitest';

import { cx } from './cx';

describe('cx', () => {
	it('joins the names that apply and leaves the rest out', () => {
		expect(cx('menu', false, undefined, 'menu-wide', null, '')).toBe('menu menu-wide');
	});

	it('is empty when nothing applies', () => {
		expect(cx(false, undefined)).toBe('');
	});
});
