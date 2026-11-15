import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { API_PATHS } from '@archeion/shared';

import { buildWorkerTasks } from '../../composition/workerTasks';
import { createApiActions, type ApiActions, type Person } from '../../test/apiActions';
import { buildTestApp, QUIET_FAILURE_LOG, type TestApp } from '../../test/buildTestApp';
import { STALE_UPLOAD_GRACE_SECONDS } from './uploadPolicy';

const SIZE_BYTES = 2048;

describe('releaseStaleUploads', () => {
	let testApp: TestApp;
	let actions: ApiActions;
	let ana: Person;

	beforeEach(async () => {
		testApp = await buildTestApp();
		actions = createApiActions(testApp);
		ana = await actions.signInPerson('ana@example.com');
	});

	afterEach(async () => {
		await testApp.close();
	});

	function tasks() {
		return buildWorkerTasks({
			pool: testApp.database.pool,
			storage: testApp.storage.storage,
			contentSigner: testApp.storage.signer,
			failureLog: QUIET_FAILURE_LOG,
		});
	}

	async function startUpload(name: string): Promise<void> {
		const upload = { parentId: ana.rootFolderId, name, sizeBytes: SIZE_BYTES, onConflict: 'fail' };
		const response = await actions.send(ana, 'POST', API_PATHS.uploads, upload);

		expect(response.statusCode).toBe(201);
	}

	// An upload the browser left half way holds a slot and its bytes; the owner may never upload
	// again to free them on the way.
	it('gives back what an upload abandoned long ago holds, and leaves a recent one alone', async () => {
		await startUpload('abandonado.pdf');
		await startUpload('recente.pdf');
		await testApp.database.pool.query(`update nodes set upload_expires_at = now() - make_interval(secs => $1) where name = 'abandonado.pdf'`, [
			STALE_UPLOAD_GRACE_SECONDS * 2,
		]);

		expect((await actions.readUsage(ana)).reservedBytes).toBe(SIZE_BYTES * 2);

		const released = await tasks().releaseStaleUploads();
		const pending = await testApp.database.pool.query<{ name: string }>(`select name from nodes where status = 'pending'`);

		expect(released).toEqual({ owners: 1, failures: [] });
		expect((await actions.readUsage(ana)).reservedBytes).toBe(SIZE_BYTES);
		expect(pending.rows.map((row) => row.name)).toEqual(['recente.pdf']);
	});
});
