import { describe, expect, it } from 'vitest';

import { isSafeLink } from './safeLink';

describe('isSafeLink', () => {
	it.each(['https://example.com', 'http://example.com/a?b=c', 'mailto:ana@example.com', ' HTTPS://EXAMPLE.COM'])('follows %s', (href) => {
		expect(isSafeLink(href)).toBe(true);
	});

	it.each(['javascript:alert(1)', ' javascript:alert(1)', 'data:text/html,<script>', 'file:///etc/passwd', 'vbscript:x', '//example.com', ''])(
		'keeps %s as text',
		(href) => {
			expect(isSafeLink(href)).toBe(false);
		},
	);
});
