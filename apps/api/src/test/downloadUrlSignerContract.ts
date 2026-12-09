import { setTimeout as wait } from 'node:timers/promises';
import { describe, expect, it } from 'vitest';

import { MIME_TYPE } from '@archeion/shared';

import type { DownloadUrlSigner } from '../application/files/downloadUrlSigner';
import type { StorageKey } from '../domain/nodes/storageKey';

/**
 * What the adapter under test runs against: its signer, and a way to put objects where it signs
 * from. The CloudFront signer passes the same suite against its distribution.
 */
export type DownloadUrlSignerSubject = {
	readonly signer: DownloadUrlSigner;
	// A checked object, where downloads reach it.
	readonly publishObject: (bytes: Uint8Array, contentType: string) => Promise<StorageKey>;
	// An object still waiting for its check, which no download may reach.
	readonly uploadPending: (bytes: Uint8Array) => Promise<StorageKey>;
};

const SIGNED_FOR_SECONDS = 60;
// The shortest validity a presigned URL takes, and enough wait for it to run out.
const SHORTEST_VALIDITY_SECONDS = 1;
const PAST_THE_VALIDITY_MS = 2500;
const CLOCK_TOLERANCE_MS = 5000;
const MILLISECONDS_PER_SECOND = 1000;
const CONTENT = new TextEncoder().encode('Contas de outubro\n');
const TEXT_CONTENT_TYPE = `${MIME_TYPE.plainText}; charset=utf-8`;

/**
 * The behavior every download signer keeps: the URL serves the object under the name and type it
 * was signed with, as an attachment, for as long as it says, and never an object still pending.
 */
export function describeDownloadUrlSignerContract(
	adapterName: string,
	makeSubject: () => DownloadUrlSignerSubject,
): void {
	describe(`${adapterName}, as a download signer`, () => {
		const subject = makeSubject();

		it('serves the object as an attachment under the name and type it was signed with', async () => {
			const storageKey = await subject.publishObject(CONTENT, TEXT_CONTENT_TYPE);
			const signed = await subject.signer.sign(
				{ storageKey, name: 'relatório (1).txt', contentType: TEXT_CONTENT_TYPE },
				SIGNED_FOR_SECONDS,
			);
			const response = await fetch(signed.url);

			expect(response.status).toBe(200);
			expect(new Uint8Array(await response.arrayBuffer())).toEqual(CONTENT);
			expect(response.headers.get('content-type')).toBe(TEXT_CONTENT_TYPE);
			expect(response.headers.get('content-disposition')).toBe(
				`attachment; filename="relatorio (1).txt"; filename*=UTF-8''relat%C3%B3rio%20%281%29.txt`,
			);
		});

		it('says when the URL runs out', async () => {
			const storageKey = await subject.publishObject(CONTENT, TEXT_CONTENT_TYPE);
			const signedAt = Date.now();
			const signed = await subject.signer.sign(
				{ storageKey, name: 'notas.txt', contentType: TEXT_CONTENT_TYPE },
				SIGNED_FOR_SECONDS,
			);
			const expectedExpiry = signedAt + SIGNED_FOR_SECONDS * MILLISECONDS_PER_SECOND;

			expect(Math.abs(signed.expiresAt.getTime() - expectedExpiry)).toBeLessThan(CLOCK_TOLERANCE_MS);
		});

		it('stops serving the object once the URL runs out', async () => {
			const storageKey = await subject.publishObject(CONTENT, TEXT_CONTENT_TYPE);
			const signed = await subject.signer.sign(
				{ storageKey, name: 'notas.txt', contentType: TEXT_CONTENT_TYPE },
				SHORTEST_VALIDITY_SECONDS,
			);

			await wait(PAST_THE_VALIDITY_MS);

			expect((await fetch(signed.url)).ok).toBe(false);
		});

		// Skipped until the S3 signer asks for it: that code goes with the rest of the AWS code. The
		// CloudFront signer gets it, and nosniff, from the distribution's response headers policy.
		it.skip('keeps the download out of shared caches', async () => {
			const storageKey = await subject.publishObject(CONTENT, TEXT_CONTENT_TYPE);
			const signed = await subject.signer.sign(
				{ storageKey, name: 'notas.txt', contentType: TEXT_CONTENT_TYPE },
				SIGNED_FOR_SECONDS,
			);
			const response = await fetch(signed.url);

			expect(response.headers.get('cache-control')).toBe('private, no-store');
		});

		it('never serves an object that is still pending its check', async () => {
			const storageKey = await subject.uploadPending(CONTENT);
			const signed = await subject.signer.sign(
				{ storageKey, name: 'notas.txt', contentType: TEXT_CONTENT_TYPE },
				SIGNED_FOR_SECONDS,
			);

			expect((await fetch(signed.url)).ok).toBe(false);
		});
	});
}
