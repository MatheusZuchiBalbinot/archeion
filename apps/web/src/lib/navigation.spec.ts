import { describe, expect, it } from 'vitest';

import { navigateTo } from './navigation';

describe('navigateTo', () => {
	it.each(['javascript:alert(1)', 'data:text/html,<p>x</p>', '/relative/path', 'not a url'])(
		'refuses %s without navigating',
		(url) => {
			const before = window.location.href;

			expect(navigateTo(url)).toBe(false);
			expect(window.location.href).toBe(before);
		},
	);
});
