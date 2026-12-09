import { describe, expect, it, vi } from 'vitest';

import demoNginx from '../../../deploy/demo/nginx.conf?raw';
import { refuseMissingFile, type AskedRequest } from './missingFiles';

const PASSED_ON = 'passed on to the app';

// The status the middleware answers a request with, or PASSED_ON when it leaves it to the app.
function answerTo(request: AskedRequest): number | typeof PASSED_ON {
	const response = { statusCode: 200, end: vi.fn() };
	const next = vi.fn();

	refuseMissingFile(request, response, next);

	return next.mock.calls.length > 0 ? PASSED_ON : response.statusCode;
}

describe('refuseMissingFile', () => {
	it.each(['/llms.txt', '/robots.txt', '/.well-known/ai-catalog.json', '/assets/gone-abc123.js'])(
		'answers 404 for the file %s',
		(url) => {
			expect(answerTo({ url })).toBe(404);
		},
	);

	it.each(['/', '/folders/01a1bc7b-fd81-7fff-a209-87bce19f7fd3', '/search?q=report.pdf', '/s/F7J9nd_W-x'])(
		'passes the page %s on to the app',
		(url) => {
			expect(answerTo({ url })).toBe(PASSED_ON);
		},
	);

	it('judges by the address asked, after the dev server rewrote it to the page', () => {
		expect(answerTo({ url: '/index.html', originalUrl: '/llms.txt' })).toBe(404);
		expect(answerTo({ url: '/index.html', originalUrl: '/recent' })).toBe(PASSED_ON);
	});

	it('has its twin in the demo’s nginx', () => {
		expect(demoNginx).toContain('location ~ \\.[^/]+$ {\n\t\ttry_files $uri =404;');
	});
});
