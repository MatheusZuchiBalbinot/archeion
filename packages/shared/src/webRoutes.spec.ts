import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { safeReturnPath } from './webRoutes';

describe('safeReturnPath', () => {
	it('keeps a path of the app, with its query', () => {
		expect(safeReturnPath('/folders/01900000-0000-7000-8000-000000000002?preview=x')).toBe(
			'/folders/01900000-0000-7000-8000-000000000002?preview=x',
		);
		expect(safeReturnPath('/')).toBe('/');
	});

	it('refuses another site, however it is written', () => {
		for (const address of [
			'https://evil.example',
			'//evil.example',
			'/\\evil.example',
			'/\t/evil.example',
			'evil.example',
			'javascript:alert(1)',
			'',
		]) {
			expect(safeReturnPath(address)).toBeNull();
		}
	});

	it("refuses the API's paths and nothing at all", () => {
		expect(safeReturnPath('/api/auth/logout')).toBeNull();
		expect(safeReturnPath(null)).toBeNull();
		expect(safeReturnPath(undefined)).toBeNull();
	});

	it('only ever gives a path that a browser keeps on this site', () => {
		fc.assert(
			fc.property(fc.string(), (value) => {
				const path = safeReturnPath(value);

				return path === null || (path.startsWith('/') && !path.startsWith('//') && !/[\\\s]/.test(path));
			}),
		);
	});
});
