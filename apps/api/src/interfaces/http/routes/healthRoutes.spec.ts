import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { API_PATHS, healthResponseSchema } from '@archeion/shared';

import { buildTestApp, TEST_VERSION, type TestApp } from '../../../test/buildTestApp';

describe('GET /api/health', () => {
	let testApp: TestApp;

	beforeEach(async () => {
		testApp = await buildTestApp();
	});

	afterEach(async () => {
		await testApp.app.close();
	});

	it('answers ok with the running version', async () => {
		const response = await testApp.app.inject({ method: 'GET', url: API_PATHS.health });
		const body = healthResponseSchema.parse(response.json());

		expect(response.statusCode).toBe(200);
		expect(body).toEqual({ status: 'ok', version: TEST_VERSION });
	});
});
