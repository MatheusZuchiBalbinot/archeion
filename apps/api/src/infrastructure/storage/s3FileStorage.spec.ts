import { once } from 'node:events';
import { createServer, type AddressInfo, type Server, type Socket } from 'node:net';
import { HeadObjectCommand } from '@aws-sdk/client-s3';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createS3Client } from './s3FileStorage';

// What one storage call may take, retries included, before the request that made it gives up: a
// request holds a slot in flight and, often, a database connection while it waits.
const STORAGE_CALL_DEADLINE_MS = 20_000;
const TEST_MARGIN_MS = 5000;

describe('the S3 client', () => {
	let silentServer: Server;
	const sockets: Socket[] = [];

	beforeEach(async () => {
		// Takes the connection and never answers, like a storage endpoint that hangs.
		silentServer = createServer((socket) => sockets.push(socket));
		silentServer.listen(0, '127.0.0.1');
		await once(silentServer, 'listening');
		vi.stubEnv('AWS_ACCESS_KEY_ID', 'test-access-key');
		vi.stubEnv('AWS_SECRET_ACCESS_KEY', 'test-secret-key');
	});

	afterEach(async () => {
		vi.unstubAllEnvs();
		sockets.forEach((socket) => socket.destroy());
		silentServer.close();
	});

	// Skipped until the client gets its deadline: that code goes with the rest of the AWS code.
	it.skip(
		'gives up on a storage that does not answer',
		{ timeout: STORAGE_CALL_DEADLINE_MS + TEST_MARGIN_MS },
		async () => {
			const address: AddressInfo | string | null = silentServer.address();

			if (address === null || typeof address === 'string') {
				throw new Error('The silent server listens on no TCP port');
			}

			const endpoint = new URL(`http://127.0.0.1:${String(address.port)}`);
			const client = createS3Client({ bucket: 'test-bucket', endpoint, region: 'us-east-1' });
			const startedAt = Date.now();

			await expect(client.send(new HeadObjectCommand({ Bucket: 'test-bucket', Key: 'objects/any' }))).rejects.toThrow();
			expect(Date.now() - startedAt).toBeLessThan(STORAGE_CALL_DEADLINE_MS);
		},
	);
});
