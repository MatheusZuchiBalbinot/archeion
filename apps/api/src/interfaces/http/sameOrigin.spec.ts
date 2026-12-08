import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { API_PATHS, errorResponseSchema } from '@archeion/shared';

import { buildTestApp, SAME_ORIGIN, type TestApp } from '../../test/buildTestApp';

describe('same-origin check', () => {
	let testApp: TestApp;

	beforeEach(async () => {
		testApp = await buildTestApp();
	});

	afterEach(async () => {
		await testApp.close();
	});

	it.each([
		['without an Origin header', {}],
		['from another site', { origin: 'https://evil.example' }],
	])('refuses a request that changes state %s', async (_case, headers) => {
		const response = await testApp.app.inject({ method: 'POST', url: API_PATHS.signOut, headers });

		expect(response.statusCode).toBe(403);
		expect(errorResponseSchema.parse(response.json()).error.code).toBe('forbidden');
	});

	it('lets a request from the app through', async () => {
		const response = await testApp.app.inject({ method: 'POST', url: API_PATHS.signOut, headers: SAME_ORIGIN });

		expect(response.statusCode).toBe(204);
	});

	it('does not ask a read for an Origin', async () => {
		const response = await testApp.app.inject({ method: 'GET', url: API_PATHS.health });

		expect(response.statusCode).toBe(200);
	});
});
