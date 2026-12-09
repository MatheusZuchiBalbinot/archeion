import { afterEach, describe, expect, it, vi } from 'vitest';

import { routeErrorKindOf, routeErrorMessageOf } from './routeError';

describe('routeErrorKindOf', () => {
	it('tells a missing page, a stale app after a new version, and anything else apart', () => {
		expect(routeErrorKindOf({ status: 404, statusText: 'Not Found', data: null })).toBe('notFound');
		expect(routeErrorKindOf(new TypeError('Failed to fetch dynamically imported module: /assets/Photos-1a2b.js'))).toBe(
			'newVersion',
		);
		expect(routeErrorKindOf(new TypeError('Importing a module script failed.'))).toBe('newVersion');
		expect(routeErrorKindOf(new ReferenceError('variant is not defined'))).toBe('unexpected');
		expect(routeErrorKindOf('a string')).toBe('unexpected');
	});

	it('takes a request that found no network for something else than a new version', () => {
		expect(routeErrorKindOf(new TypeError('Failed to fetch'))).toBe('unexpected');
	});

	it('says the connection is gone when the page code does not arrive offline', () => {
		vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);

		expect(routeErrorKindOf(new TypeError('Failed to fetch dynamically imported module: /assets/Photos-1a2b.js'))).toBe(
			'offline',
		);
	});
});

afterEach(() => {
	vi.restoreAllMocks();
});

describe('routeErrorMessageOf', () => {
	it('gives the error’s name and message, or a response’s status, never a stack', () => {
		const error = new ReferenceError('variant is not defined');

		expect(routeErrorMessageOf(error)).toBe('ReferenceError: variant is not defined');
		expect(routeErrorMessageOf({ status: 500, statusText: 'Server Error' })).toBe('500 Server Error');
	});
});
