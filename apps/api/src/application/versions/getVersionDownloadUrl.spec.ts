import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { fileVersionIdSchema, nodeIdSchema, userIdSchema } from '@archeion/shared';

import { buildRepositories } from '../../composition/repositories';
import { createDatabase } from '../../infrastructure/database/database';
import { createApiActions, type ApiActions, type Person } from '../../test/apiActions';
import { buildTestApp, type TestApp } from '../../test/buildTestApp';
import type { DownloadObject, DownloadUrlSigner, SignedDownload } from '../files/downloadUrlSigner';
import { buildGetVersionDownloadUrl } from './getVersionDownloadUrl';

const UNUSED_DOWNLOAD: SignedDownload = { url: 'https://storage.test/signed', expiresAt: new Date(0) };

describe('getVersionDownloadUrl', () => {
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

	// A version is not a file of the drive: the signer gets the object and the name, nothing it would
	// have to make up.
	it('signs the version object under the file name, without dressing it as a file', async () => {
		const file = await actions.uploadFile(ana, ana.rootFolderId, 'notas.txt', new TextEncoder().encode('first'));
		const versionKey = await actions.storageKeyOf(file.id);

		await actions.uploadFile(ana, ana.rootFolderId, 'notas.txt', new TextEncoder().encode('second, longer'), 'replace');

		const versionRow = await testApp.database.pool.query(
			'select id, content_type from file_versions where file_id = $1',
			[file.id],
		);
		const versionId = fileVersionIdSchema.parse(versionRow.rows[0]?.id);
		const versionContentType: unknown = versionRow.rows[0]?.content_type;
		const signed: DownloadObject[] = [];

		function sign(object: DownloadObject): Promise<SignedDownload> {
			signed.push(object);

			return Promise.resolve(UNUSED_DOWNLOAD);
		}

		const recordingSigner: DownloadUrlSigner = { sign };
		const repositories = buildRepositories(createDatabase(testApp.database.pool));
		const getVersionDownloadUrl = buildGetVersionDownloadUrl({
			versions: repositories.versions,
			signer: recordingSigner,
		});
		const target = { ownerId: userIdSchema.parse(ana.id), fileId: nodeIdSchema.parse(file.id), versionId };

		await getVersionDownloadUrl(target);

		expect(signed).toEqual([{ storageKey: versionKey, name: 'notas.txt', contentType: versionContentType }]);
	});
});
