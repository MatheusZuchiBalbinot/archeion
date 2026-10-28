import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { API_PATHS } from '@archeion/shared';

import { buildTestApp, type TestApp } from '../../test/buildTestApp';

const SECRET_IN_PATH = 'k7Qe2s9vXbN4pL0aZr8tYw';

describe('request logging', () => {
	let testApp: TestApp;

	beforeEach(async () => {
		testApp = await buildTestApp();
	});

	afterEach(async () => {
		await testApp.close();
	});

	it('logs a matched request by its route template, without headers', async () => {
		const headers = { cookie: 'session=abc' };

		await testApp.app.inject({ method: 'GET', url: `${API_PATHS.health}?token=${SECRET_IN_PATH}`, headers });

		const requestLogs = testApp.readLogs().filter(hasRequestField);

		expect(requestLogs).not.toHaveLength(0);
		expect(requestLogs[0]?.['req']).toEqual({ id: expect.any(String), method: 'GET', route: API_PATHS.health });
		expect(JSON.stringify(testApp.readLogs())).not.toContain(SECRET_IN_PATH);
		expect(JSON.stringify(testApp.readLogs())).not.toContain('session=abc');
	});

	it('never logs the raw path of a request that matched no route', async () => {
		await testApp.app.inject({ method: 'GET', url: `/api/public/shares/${SECRET_IN_PATH}` });

		expect(JSON.stringify(testApp.readLogs())).not.toContain(SECRET_IN_PATH);
	});
});

function hasRequestField(line: Record<string, unknown>): boolean {
	return 'req' in line;
}
