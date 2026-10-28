import { afterEach, describe, expect, it } from 'vitest';

import { API_PATHS, healthResponseSchema } from '@archeion/shared';

import { buildTestApp, TEST_VERSION, type TestApp } from '../../../test/buildTestApp';

describe('GET /api/health', () => {
	let testApp: TestApp | undefined;

	afterEach(async () => {
		await testApp?.close();
		testApp = undefined;
	});

	it('answers ok with the running version when the database answers', async () => {
		testApp = await buildTestApp();

		const response = await testApp.app.inject({ method: 'GET', url: API_PATHS.health });

		expect(response.statusCode).toBe(200);
		expect(healthResponseSchema.parse(response.json())).toEqual({ status: 'ok', version: TEST_VERSION });
	});

	it('answers 503 degraded when the database does not answer', async () => {
		testApp = await buildTestApp({ checkDatabase: () => Promise.resolve(false) });

		const response = await testApp.app.inject({ method: 'GET', url: API_PATHS.health });

		expect(response.statusCode).toBe(503);
		expect(healthResponseSchema.parse(response.json())).toEqual({ status: 'degraded', version: TEST_VERSION });
	});
});
