import { vi } from 'vitest';

/**
 * Makes every `fetch` answer with this status and body. Vitest restores the spy after each test.
 */
export function mockFetchResponse(status: number, body: string): void {
	vi.spyOn(globalThis, 'fetch').mockImplementation(() => Promise.resolve(new Response(body, { status })));
}

/**
 * Makes every `fetch` reject, as when the network is down.
 */
export function mockFetchFailure(): void {
	vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));
}
