import { gunzipSync, gzipSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { API_PATHS } from '@archeion/shared';

import { buildTestApp, SAME_ORIGIN, type TestApp } from '../../test/buildTestApp';

const LIST_PATH = '/test/list';
const SMALL_PATH = '/test/small';
// A page of a list, as the drive's routes answer: well past the size worth compressing.
const LIST_ITEMS = 200;
// Far past the body limit once inflated, a few kilobytes as sent.
const INFLATED_BODY_BYTES = 1024 * 1024;
const PAYLOAD_TOO_LARGE = 413;

describe('compression', () => {
	let testApp: TestApp;

	beforeEach(async () => {
		testApp = await buildTestApp();
		testApp.app.get(LIST_PATH, async () => ({
			items: Array.from({ length: LIST_ITEMS }, (_, index) => ({ id: index, name: `Item ${String(index)}` })),
		}));
		testApp.app.get(SMALL_PATH, async () => ({ ok: true }));
	});

	afterEach(async () => {
		await testApp.close();
	});

	it('compresses a list for a client that accepts it, and the JSON reads back the same', async () => {
		const plain = await testApp.app.inject({ method: 'GET', url: LIST_PATH });
		const compressed = await testApp.app.inject({
			method: 'GET',
			url: LIST_PATH,
			headers: { 'accept-encoding': 'gzip' },
		});

		expect(compressed.headers['content-encoding']).toBe('gzip');
		expect(compressed.rawPayload.length).toBeLessThan(plain.rawPayload.length);
		expect(gunzipSync(compressed.rawPayload).toString()).toBe(plain.body);
	});

	it('leaves a small answer as it is', async () => {
		const response = await testApp.app.inject({
			method: 'GET',
			url: SMALL_PATH,
			headers: { 'accept-encoding': 'gzip' },
		});

		expect(response.headers['content-encoding']).toBeUndefined();
	});

	// The plugin also inflates compressed request bodies: the body limit counts what comes out.
	it('refuses a compressed body that inflates past the body limit', async () => {
		const body = gzipSync(Buffer.alloc(INFLATED_BODY_BYTES, ' '));
		const headers = { ...SAME_ORIGIN, 'content-type': 'application/json', 'content-encoding': 'gzip' };
		const response = await testApp.app.inject({ method: 'POST', url: API_PATHS.clientErrors, headers, body });

		expect(response.statusCode).toBe(PAYLOAD_TOO_LARGE);
	});
});
