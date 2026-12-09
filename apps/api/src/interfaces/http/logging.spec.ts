import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { API_PATHS } from '@archeion/shared';

import { createApiActions } from '../../test/apiActions';
import { buildTestApp, type TestApp } from '../../test/buildTestApp';

// Stands for a share link's token, which a path can carry and no log line may.
const TOKEN_IN_PATH = 'share-token-that-must-stay-out-of-the-logs';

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

		await testApp.app.inject({ method: 'GET', url: `${API_PATHS.health}?token=${TOKEN_IN_PATH}`, headers });

		const requestLogs = testApp.readLogs().filter(hasRequestField);

		expect(requestLogs).not.toHaveLength(0);
		expect(requestLogs[0]?.['req']).toEqual({ id: expect.any(String), method: 'GET', route: API_PATHS.health });
		expect(JSON.stringify(testApp.readLogs())).not.toContain(TOKEN_IN_PATH);
		expect(JSON.stringify(testApp.readLogs())).not.toContain('session=abc');
	});

	it("says whose request it was by the person's id, never their email", async () => {
		const ana = await createApiActions(testApp).signInPerson('ana@example.com');

		await testApp.app.inject({ method: 'GET', url: API_PATHS.me, headers: { cookie: ana.cookie } });

		const requestId = lastRequestIdOf(testApp, API_PATHS.me);
		const completion = testApp
			.readLogs()
			.find((line) => line['msg'] === 'request completed' && line['reqId'] === requestId);

		expect(completion?.['userId']).toBe(ana.id);
		expect(JSON.stringify(testApp.readLogs())).not.toContain('ana@example.com');
	});

	it('never logs the raw path of a request that matched no route', async () => {
		await testApp.app.inject({ method: 'GET', url: `/api/public/shares/${TOKEN_IN_PATH}` });

		expect(JSON.stringify(testApp.readLogs())).not.toContain(TOKEN_IN_PATH);
	});
});

function hasRequestField(line: Record<string, unknown>): boolean {
	return 'req' in line;
}

// The id of the last request logged on this route: the completion line carries the id, not the route.
function lastRequestIdOf(testApp: TestApp, route: string): unknown {
	const incoming = testApp
		.readLogs()
		.filter((line) => hasRequestField(line) && JSON.stringify(line['req']).includes(route));

	return incoming.at(-1)?.['reqId'];
}
