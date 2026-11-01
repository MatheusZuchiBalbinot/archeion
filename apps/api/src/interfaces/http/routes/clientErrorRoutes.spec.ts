import type { LightMyRequestResponse } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { API_PATHS, MAX_CLIENT_ERROR_MESSAGE } from '@archeion/shared';

import { errorCodeOf } from '../../../test/apiActions';
import { buildTestApp, SAME_ORIGIN, type TestApp } from '../../../test/buildTestApp';

describe('client errors', () => {
	let testApp: TestApp;

	beforeEach(async () => {
		testApp = await buildTestApp();
	});

	afterEach(async () => {
		await testApp.close();
	});

	function report(payload: object, headers: Record<string, string> = SAME_ORIGIN): Promise<LightMyRequestResponse> {
		return testApp.app.inject({ method: 'POST', url: API_PATHS.clientErrors, headers, payload });
	}

	it('logs a screen that broke in the browser, from anyone, with the request id', async () => {
		const response = await report({ message: 'TypeError: items is undefined' });
		const logged = testApp.readLogs().find((line) => line['clientError'] !== undefined);

		expect(response.statusCode).toBe(204);
		expect(logged).toMatchObject({ clientError: 'TypeError: items is undefined', reqId: expect.any(String) });
	});

	it('refuses a report from another site, or one too long to be a message', async () => {
		expect((await report({ message: 'x' }, { origin: 'https://elsewhere.example' })).statusCode).toBe(403);
		expect(errorCodeOf(await report({ message: 'x'.repeat(MAX_CLIENT_ERROR_MESSAGE + 1) }))).toBe('validation_failed');
	});
});
