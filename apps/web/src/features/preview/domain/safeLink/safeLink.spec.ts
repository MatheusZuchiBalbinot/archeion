import { describe, expect, it } from 'vitest';

import { isSafeLink, webHostOf } from './safeLink';

describe('isSafeLink', () => {
	it.each(['https://example.com', 'http://example.com/a?b=c', 'mailto:ana@example.com', ' HTTPS://EXAMPLE.COM'])(
		'follows %s',
		(href) => {
			expect(isSafeLink(href)).toBe(true);
		},
	);

	it.each([
		'javascript:alert(1)',
		' javascript:alert(1)',
		'data:text/html,<script>',
		'file:///etc/passwd',
		'vbscript:x',
		'//example.com',
		'',
	])('keeps %s as text', (href) => {
		expect(isSafeLink(href)).toBe(false);
	});
});

describe('webHostOf', () => {
	it.each([
		['https://evil.example/?d=1', 'evil.example'],
		['HTTP://Example.com:8080/a', 'example.com:8080'],
		['mailto:ana@example.com', null],
		['https://', null],
	])('shows %s as %s', (href, host) => {
		expect(webHostOf(href)).toBe(host);
	});
});
