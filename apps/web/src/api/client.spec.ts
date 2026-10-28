import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { mockFetchFailure, mockFetchResponse } from '@/test/mockFetch';

import { getJson } from './client';

const itemSchema = z.object({ name: z.string() });

describe('getJson', () => {
	it('returns the parsed body of a successful response', async () => {
		mockFetchResponse(200, JSON.stringify({ name: 'report.pdf' }));

		const result = await getJson('/api/item', itemSchema);

		expect(result).toEqual({ ok: true, data: { name: 'report.pdf' } });
	});

	it('returns invalid_response when a successful body does not match the schema', async () => {
		mockFetchResponse(200, JSON.stringify({ title: 'report.pdf' }));

		const result = await getJson('/api/item', itemSchema);

		expect(result).toEqual({ ok: false, error: 'invalid_response' });
	});

	it('returns the code of an API error response', async () => {
		mockFetchResponse(404, JSON.stringify({ error: { code: 'not_found', message: 'Route not found' } }));

		const result = await getJson('/api/item', itemSchema);

		expect(result).toEqual({ ok: false, error: 'not_found' });
	});

	it('returns invalid_response when an error body is not the API shape', async () => {
		mockFetchResponse(502, '<html>Bad gateway</html>');

		const result = await getJson('/api/item', itemSchema);

		expect(result).toEqual({ ok: false, error: 'invalid_response' });
	});

	it('returns network_error when the request never gets an answer', async () => {
		mockFetchFailure();

		const result = await getJson('/api/item', itemSchema);

		expect(result).toEqual({ ok: false, error: 'network_error' });
	});
});
