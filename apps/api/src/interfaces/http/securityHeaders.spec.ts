import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { API_PATHS } from '@archeion/shared';

import { buildTestApp, type TestApp } from '../../test/buildTestApp';

describe('security headers', () => {
	let testApp: TestApp;

	beforeEach(async () => {
		testApp = await buildTestApp();
	});

	afterEach(async () => {
		await testApp.close();
	});

	it('go out with every response, an error too, and nothing tells the framework', async () => {
		const health = await testApp.app.inject({ method: 'GET', url: API_PATHS.health });
		const refused = await testApp.app.inject({ method: 'GET', url: API_PATHS.me });

		for (const response of [health, refused]) {
			expect(response.headers['x-content-type-options']).toBe('nosniff');
			expect(response.headers['content-security-policy']).toBe("default-src 'none'; frame-ancestors 'none'");
			expect(response.headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
			expect(response.headers['x-powered-by']).toBeUndefined();
		}

		expect(refused.statusCode).toBe(401);
	});
});
