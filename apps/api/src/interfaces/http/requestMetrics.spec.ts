import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { API_PATHS } from '@archeion/shared';

import { buildTestApp, type TestApp } from '../../test/buildTestApp';

const SECRET_IN_PATH = 'k7Qe2s9vXbN4pL0aZr8tYw';

describe('request metrics', () => {
	let testApp: TestApp;

	beforeEach(async () => {
		testApp = await buildTestApp();
	});

	afterEach(async () => {
		await testApp.close();
	});

	function metricLines(): ReadonlyArray<Record<string, unknown>> {
		return testApp.readLogs().filter((line) => line['msg'] === 'request metrics');
	}

	it('declares the duration and the server errors of each request, by route template and method', async () => {
		await testApp.app.inject({ method: 'GET', url: API_PATHS.health });

		expect(metricLines()).toEqual([
			expect.objectContaining({
				route: API_PATHS.health,
				method: 'GET',
				duration_ms: expect.any(Number),
				server_errors: 0,
				_aws: expect.objectContaining({
					CloudWatchMetrics: [expect.objectContaining({ Namespace: 'Archeion/Api', Dimensions: [['route', 'method']] })],
				}),
			}),
		]);
	});

	it('counts a client error as no server error, and never names an unmatched path', async () => {
		await testApp.app.inject({ method: 'GET', url: `/api/public/shares/${SECRET_IN_PATH}/nothing` });

		expect(metricLines()).toEqual([expect.objectContaining({ route: 'unmatched', server_errors: 0 })]);
		expect(JSON.stringify(metricLines())).not.toContain(SECRET_IN_PATH);
	});

	it('counts an answer of 500 or above as a server error', async () => {
		await testApp.close();
		testApp = await buildTestApp({ checkDatabase: async () => false });

		await testApp.app.inject({ method: 'GET', url: API_PATHS.health });

		expect(metricLines()).toEqual([expect.objectContaining({ route: API_PATHS.health, server_errors: 1 })]);
	});
});
