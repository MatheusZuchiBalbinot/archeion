import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ApiResult } from '@/api/client';

import { checkSentUpload } from './checkSentUpload';

const BUSY: ApiResult<string> = { ok: false, error: 'server_busy' };
const REJECTED: ApiResult<string> = { ok: false, error: 'file_content_rejected' };
const PUBLISHED: ApiResult<string> = { ok: true, data: 'notas.txt' };

describe('checkSentUpload', () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it('asks again after a failure that may pass, until the check answers', async () => {
		const check = vi
			.fn<() => Promise<ApiResult<string>>>()
			.mockResolvedValueOnce(BUSY)
			.mockResolvedValueOnce(PUBLISHED);
		const result = checkSentUpload(check, new AbortController().signal);

		await vi.runAllTimersAsync();

		await expect(result).resolves.toEqual(PUBLISHED);
		expect(check).toHaveBeenCalledTimes(2);
	});

	it('gives up after the last try, with the last failure', async () => {
		const check = vi.fn<() => Promise<ApiResult<string>>>().mockResolvedValue(BUSY);
		const result = checkSentUpload(check, new AbortController().signal);

		await vi.runAllTimersAsync();

		await expect(result).resolves.toEqual(BUSY);
		expect(check).toHaveBeenCalledTimes(3);
	});

	it('answers a failure no wait can fix at once', async () => {
		const check = vi.fn<() => Promise<ApiResult<string>>>().mockResolvedValue(REJECTED);

		await expect(checkSentUpload(check, new AbortController().signal)).resolves.toEqual(REJECTED);
		expect(check).toHaveBeenCalledTimes(1);
	});

	it('stops waiting when the upload is canceled', async () => {
		const controller = new AbortController();
		const check = vi.fn<() => Promise<ApiResult<string>>>().mockResolvedValue(BUSY);
		const result = checkSentUpload(check, controller.signal);

		await vi.advanceTimersByTimeAsync(0);
		controller.abort();

		await expect(result).resolves.toEqual(BUSY);
		expect(check).toHaveBeenCalledTimes(1);
	});
});
