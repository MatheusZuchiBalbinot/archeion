import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { API_PATHS, errorResponseSchema } from '@archeion/shared';

import { buildTestApp, type TestApp } from '../../test/buildTestApp';
import { MAX_REQUESTS_IN_FLIGHT } from './loadShedding';

const DRIVE_WIDE_PATH = '/test/drive-wide';
const SLOW_PATH = '/test/slow';
// What the slots take: 2 running and 8 waiting.
const DRIVE_WIDE_TAKEN = 10;

describe('load shedding', () => {
	let testApp: TestApp;
	let openGate: () => void;
	let gate: Promise<void>;

	beforeEach(async () => {
		testApp = await buildTestApp();
		({ promise: gate, resolve: openGate } = Promise.withResolvers<void>());
		testApp.app.get(DRIVE_WIDE_PATH, { config: { isDriveWide: true } }, waitForGate);
		testApp.app.get(SLOW_PATH, waitForGate);

		async function waitForGate(): Promise<{ ok: boolean }> {
			await gate;

			return { ok: true };
		}
	});

	afterEach(async () => {
		openGate();
		await testApp.close();
	});

	// A burst of drive-wide reads waits its turn up to a point; past it, the server says it is busy
	// at once instead of holding the pool from every other route.
	it('refuses a drive-wide read past the running and waiting slots with server_busy', async () => {
		const burst = Array.from({ length: DRIVE_WIDE_TAKEN + 1 }, () => testApp.app.inject({ method: 'GET', url: DRIVE_WIDE_PATH }));
		// Every read that took a slot waits at the gate, so the first answer is the one refused.
		const first = await Promise.race(burst);

		expect(first.statusCode).toBe(503);
		expect(errorResponseSchema.parse(first.json()).error.code).toBe('server_busy');
		expect(first.headers['retry-after']).toBe('1');

		openGate();

		const statuses = (await Promise.all(burst)).map((response) => response.statusCode);

		expect(statuses.filter((status) => status === 200)).toHaveLength(DRIVE_WIDE_TAKEN);
	});

	it('gives the slots back, so reads after a burst run again', async () => {
		openGate();
		await Promise.all(Array.from({ length: DRIVE_WIDE_TAKEN }, () => testApp.app.inject({ method: 'GET', url: DRIVE_WIDE_PATH })));

		const later = await testApp.app.inject({ method: 'GET', url: DRIVE_WIDE_PATH });

		expect(later.statusCode).toBe(200);
	});

	// Past the limit the process answers at once, and the health check still tells the truth.
	it('refuses requests past the limit in flight with server_busy, and still answers the health check', async () => {
		const held = Array.from({ length: MAX_REQUESTS_IN_FLIGHT }, () => testApp.app.inject({ method: 'GET', url: SLOW_PATH }));
		const extra = testApp.app.inject({ method: 'GET', url: SLOW_PATH });
		const first = await Promise.race([...held, extra]);
		const health = await testApp.app.inject({ method: 'GET', url: API_PATHS.health });

		expect(first.statusCode).toBe(503);
		expect(errorResponseSchema.parse(first.json()).error.code).toBe('server_busy');
		expect(health.statusCode).toBe(200);

		openGate();
		await Promise.all([...held, extra]);
	});
});
