import { afterEach, describe, expect, it } from 'vitest';

import { API_PATHS, healthResponseSchema } from '@archeion/shared';

import { buildIsWorkerAlive } from '../../../application/operations/workerLiveness';
import { systemClock } from '../../../application/shared/clock';
import { buildTestApp, TEST_VERSION, type TestApp } from '../../../test/buildTestApp';

// Past the five minutes a running worker never stays silent.
const SILENT_WORKER_MS = 10 * 60_000;

describe('GET /api/health', () => {
	let testApp: TestApp | undefined;

	afterEach(async () => {
		await testApp?.close();
		testApp = undefined;
	});

	it('answers ok with the running version when the database answers and the worker beats', async () => {
		testApp = await buildTestApp({ isWorkerAlive: () => Promise.resolve(true) });

		const response = await testApp.app.inject({ method: 'GET', url: API_PATHS.health });

		expect(response.statusCode).toBe(200);
		expect(healthResponseSchema.parse(response.json())).toEqual({ status: 'ok', version: TEST_VERSION });
	});

	it('answers 503 degraded when the database does not answer', async () => {
		testApp = await buildTestApp({
			checkDatabase: () => Promise.resolve(false),
			isWorkerAlive: () => Promise.resolve(true),
		});

		const response = await testApp.app.inject({ method: 'GET', url: API_PATHS.health });

		expect(response.statusCode).toBe(503);
		expect(healthResponseSchema.parse(response.json())).toEqual({ status: 'degraded', version: TEST_VERSION });
	});

	// The API still serves: only the background work (copies, rewinds, the trash's purge) waits.
	it('answers 200 degraded when the worker has gone silent', async () => {
		const lastBeatAt = new Date(Date.now() - SILENT_WORKER_MS);

		testApp = await buildTestApp({
			isWorkerAlive: buildIsWorkerAlive({ lastBeatAt: () => Promise.resolve(lastBeatAt) }, systemClock),
		});

		const response = await testApp.app.inject({ method: 'GET', url: API_PATHS.health });

		expect(response.statusCode).toBe(200);
		expect(healthResponseSchema.parse(response.json())).toEqual({ status: 'degraded', version: TEST_VERSION });
	});

	it('asks the database once for calls that arrive together', async () => {
		let databaseChecks = 0;

		async function countedCheck(): Promise<boolean> {
			databaseChecks += 1;

			return true;
		}

		const countingApp = await buildTestApp({ checkDatabase: countedCheck, isWorkerAlive: () => Promise.resolve(true) });

		testApp = countingApp;

		const calls = Array.from({ length: 5 }, () => countingApp.app.inject({ method: 'GET', url: API_PATHS.health }));

		await Promise.all(calls);

		expect(databaseChecks).toBe(1);
	});
});
