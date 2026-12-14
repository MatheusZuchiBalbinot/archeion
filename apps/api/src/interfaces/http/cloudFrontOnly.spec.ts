import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { API_PATHS, errorResponseSchema } from '@archeion/shared';

import { buildTestApp, TEST_ORIGIN_SECRET, type TestApp } from '../../test/buildTestApp';

const THROUGH_CLOUDFRONT = { 'x-origin-verify': TEST_ORIGIN_SECRET };

describe('CloudFront-only API', () => {
	let testApp: TestApp;

	beforeEach(async () => {
		testApp = await buildTestApp({}, undefined, { CLOUDFRONT_ONLY: 'true' });
	});

	afterEach(async () => {
		await testApp.close();
	});

	it.each([
		['without the origin secret', {}],
		['with another secret', { 'x-origin-verify': 'not-the-origin-secret-but-just-as-long' }],
	])('refuses a request %s', async (_case, headers) => {
		const response = await testApp.app.inject({ method: 'GET', url: API_PATHS.me, headers });

		expect(response.statusCode).toBe(403);
		expect(errorResponseSchema.parse(response.json()).error.code).toBe('forbidden');
	});

	it('lets a request through CloudFront reach the route', async () => {
		const response = await testApp.app.inject({ method: 'GET', url: API_PATHS.me, headers: THROUGH_CLOUDFRONT });

		expect(response.statusCode).toBe(401);
	});

	it('answers the health check without the secret, for the machine checking a release', async () => {
		const response = await testApp.app.inject({ method: 'GET', url: API_PATHS.health });

		expect(response.statusCode).toBe(200);
	});
});

describe('API open to direct requests, as outside production', () => {
	let testApp: TestApp;

	beforeEach(async () => {
		testApp = await buildTestApp();
	});

	afterEach(async () => {
		await testApp.close();
	});

	it('asks no request for the origin secret', async () => {
		const response = await testApp.app.inject({ method: 'GET', url: API_PATHS.me });

		expect(response.statusCode).toBe(401);
	});
});
