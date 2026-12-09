import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { getJson, requestJson, streamEvents } from '@/api/client';
import { mockFetchFailure, mockFetchResponse } from '@/test/mockFetch';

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

	it('tells how long a busy server asked to wait', async () => {
		const body = JSON.stringify({ error: { code: 'server_busy', message: 'Busy' } });

		vi.spyOn(globalThis, 'fetch').mockResolvedValue(
			new Response(body, { status: 503, headers: { 'retry-after': '2' } }),
		);

		const result = await getJson('/api/item', itemSchema);

		expect(result).toEqual({ ok: false, error: 'server_busy', retryAfterMs: 2000 });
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

	it('sends a body as JSON, with the method and the query string', async () => {
		mockFetchResponse(200, JSON.stringify({ name: 'report.pdf' }));

		await requestJson({
			method: 'PATCH',
			path: '/api/item',
			schema: itemSchema,
			body: { name: 'report.pdf' },
			query: { cursor: 'abc' },
		});

		const [url, init] = vi.mocked(fetch).mock.calls[0] ?? [];

		expect(url).toBe('/api/item?cursor=abc');
		expect(init).toMatchObject({
			method: 'PATCH',
			body: '{"name":"report.pdf"}',
			headers: { 'content-type': 'application/json' },
		});
	});
});

// A body that arrives in the pieces given, as the network may cut it anywhere.
function streamedBody(pieces: ReadonlyArray<Uint8Array>): ReadableStream<Uint8Array> {
	return new ReadableStream({
		start(controller) {
			for (const piece of pieces) {
				controller.enqueue(piece);
			}

			controller.close();
		},
	});
}

describe('streamEvents', () => {
	it('hands on each event whole, wherever the network cut it, a character split in two included', async () => {
		const bytes = new TextEncoder().encode('data: {"name":"ação.pdf"}\n\ndata: {"name":"b"}\n\n');
		// Inside the "ç", a two-byte character, and inside the second event.
		const cut = [bytes.slice(0, 18), bytes.slice(18, 34), bytes.slice(34)];
		const events: Array<{ readonly name: string }> = [];

		vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(streamedBody(cut), { status: 200 }));

		const result = await streamEvents({ path: '/api/turn', body: {}, schema: itemSchema }, (event) =>
			events.push(event),
		);

		expect(result).toEqual({ ok: true, data: null });
		expect(events).toEqual([{ name: 'ação.pdf' }, { name: 'b' }]);
	});

	it('skips the lines the server sends only to keep the connection open', async () => {
		const events: unknown[] = [];

		mockFetchResponse(200, ': keep-alive\n\ndata: {"name":"a"}\n\n: keep-alive\n\n');

		const result = await streamEvents({ path: '/api/turn', body: {}, schema: itemSchema }, (event) =>
			events.push(event),
		);

		expect(result).toEqual({ ok: true, data: null });
		expect(events).toEqual([{ name: 'a' }]);
	});

	it('stops at an event of another shape, as invalid_response', async () => {
		const events: unknown[] = [];

		mockFetchResponse(200, 'data: {"name":"a"}\n\ndata: {"title":"b"}\n\n');

		const result = await streamEvents({ path: '/api/turn', body: {}, schema: itemSchema }, (event) =>
			events.push(event),
		);

		expect(result).toEqual({ ok: false, error: 'invalid_response' });
		expect(events).toEqual([{ name: 'a' }]);
	});

	it('returns the failure of a request refused before the stream began', async () => {
		mockFetchResponse(
			400,
			JSON.stringify({ error: { code: 'validation_failed', message: 'Request validation failed' } }),
		);

		const result = await streamEvents({ path: '/api/turn', body: {}, schema: itemSchema }, () => undefined);

		expect(result).toEqual({ ok: false, error: 'validation_failed' });
	});
});
