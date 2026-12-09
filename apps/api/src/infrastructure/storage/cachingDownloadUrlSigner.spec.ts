import { describe, expect, it } from 'vitest';

import type { DownloadObject, DownloadUrlSigner, SignedDownload } from '../../application/files/downloadUrlSigner';
import { newStorageKey } from '../../domain/nodes/storageKey';
import {
	createCachingDownloadUrlSigner,
	SIGNED_URL_CACHE_MAX_ENTRIES,
	SIGNED_URL_REUSE_MS,
} from './cachingDownloadUrlSigner';

const SIGNED_FOR_SECONDS = 300;
const MILLISECONDS_PER_SECOND = 1000;
const START = new Date('2026-11-15T12:00:00Z');

type CountingSigner = {
	readonly signer: DownloadUrlSigner;
	readonly signedCount: () => number;
};

// Signs every call anew, with a URL of its own, and counts the calls.
function countingSigner(now: () => Date): CountingSigner {
	let count = 0;

	function sign(object: DownloadObject, expiresInSeconds: number): Promise<SignedDownload> {
		count += 1;

		const expiresAt = new Date(now().getTime() + expiresInSeconds * MILLISECONDS_PER_SECOND);

		return Promise.resolve({ url: `https://storage.test/${object.storageKey}?signature=${String(count)}`, expiresAt });
	}

	return { signer: { sign }, signedCount: () => count };
}

function fileObject(name: string): DownloadObject {
	return { storageKey: newStorageKey(), name, contentType: 'image/png' };
}

describe('the caching download signer', () => {
	let now = START;
	const clock = (): Date => now;

	it('hands the same URL, with its real expiry, to a second request within the reuse window', async () => {
		now = START;
		const inner = countingSigner(clock);
		const signer = createCachingDownloadUrlSigner(inner.signer, clock);
		const photo = fileObject('praia.png');
		const first = await signer.sign(photo, SIGNED_FOR_SECONDS);

		now = new Date(START.getTime() + SIGNED_URL_REUSE_MS - 1);

		expect(await signer.sign(photo, SIGNED_FOR_SECONDS)).toEqual(first);
		expect(inner.signedCount()).toBe(1);
	});

	it('signs again once the reuse window is over', async () => {
		now = START;
		const inner = countingSigner(clock);
		const signer = createCachingDownloadUrlSigner(inner.signer, clock);
		const photo = fileObject('praia.png');
		const first = await signer.sign(photo, SIGNED_FOR_SECONDS);

		now = new Date(START.getTime() + SIGNED_URL_REUSE_MS);

		const second = await signer.sign(photo, SIGNED_FOR_SECONDS);

		expect(second.url).not.toBe(first.url);
		expect(second.expiresAt.getTime()).toBe(now.getTime() + SIGNED_FOR_SECONDS * MILLISECONDS_PER_SECOND);
		expect(inner.signedCount()).toBe(2);
	});

	it('signs again for another name, type or validity of the same object', async () => {
		now = START;
		const inner = countingSigner(clock);
		const signer = createCachingDownloadUrlSigner(inner.signer, clock);
		const photo = fileObject('praia.png');

		await signer.sign(photo, SIGNED_FOR_SECONDS);
		await signer.sign({ ...photo, name: 'praia (1).png' }, SIGNED_FOR_SECONDS);
		await signer.sign({ ...photo, contentType: 'image/jpeg' }, SIGNED_FOR_SECONDS);
		await signer.sign(photo, SIGNED_FOR_SECONDS + 1);

		expect(inner.signedCount()).toBe(4);
	});

	it('keeps at most its limit of URLs, dropping the oldest first', async () => {
		now = START;
		const inner = countingSigner(clock);
		const signer = createCachingDownloadUrlSigner(inner.signer, clock);
		const oldest = fileObject('primeira.png');
		const newest = fileObject('ultima.png');

		await signer.sign(oldest, SIGNED_FOR_SECONDS);

		for (let index = 1; index < SIGNED_URL_CACHE_MAX_ENTRIES; index += 1) {
			await signer.sign(fileObject(`foto ${String(index)}.png`), SIGNED_FOR_SECONDS);
		}

		await signer.sign(newest, SIGNED_FOR_SECONDS);
		const signedBefore = inner.signedCount();

		await signer.sign(newest, SIGNED_FOR_SECONDS);
		await signer.sign(oldest, SIGNED_FOR_SECONDS);

		expect(inner.signedCount()).toBe(signedBefore + 1);
	});
});
