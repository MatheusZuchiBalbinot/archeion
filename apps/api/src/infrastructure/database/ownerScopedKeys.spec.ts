import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createApiActions, type ApiActions, type Person } from '../../test/apiActions';
import { buildTestApp, type TestApp } from '../../test/buildTestApp';
import { SAMPLE_FILES } from '../../test/sampleFiles';

const FOREIGN_KEY_VIOLATION = '23503';

// The database's own guard of the isolation between owners, under every use case's checks: a write
// that slipped past them still could not tie one person's row to another's item.
describe('owner-scoped foreign keys', () => {
	let testApp: TestApp;
	let actions: ApiActions;
	let ana: Person;
	let bruno: Person;

	beforeEach(async () => {
		testApp = await buildTestApp();
		actions = createApiActions(testApp);
		ana = await actions.signInPerson('ana@example.com');
		bruno = await actions.signInPerson('bruno@example.com');
	});

	afterEach(async () => {
		await testApp.close();
	});

	function codeOfFailed(statement: string, values: ReadonlyArray<string>): Promise<unknown> {
		return testApp.database.pool.query(statement, [...values]).then(
			() => null,
			(error: unknown) => (error as { code?: unknown }).code,
		);
	}

	it('refuses a node of one owner inside a folder of another', async () => {
		const brunoFolder = await actions.createFolder(bruno, bruno.rootFolderId, 'Recibos');

		expect(
			await codeOfFailed('update nodes set parent_id = $1 where id = $2', [ana.rootFolderId, brunoFolder.id]),
		).toBe(FOREIGN_KEY_VIOLATION);
	});

	it('refuses a share link of one owner to a file of another', async () => {
		const anaFile = await actions.uploadFile(ana, ana.rootFolderId, 'relatório.pdf', SAMPLE_FILES.pdf);

		expect(
			await codeOfFailed(
				`insert into share_links (owner_id, node_id, token_hash, expires_at) values ($1, $2, 'x', now() + interval '1 day')`,
				[bruno.id, anaFile.id],
			),
		).toBe(FOREIGN_KEY_VIOLATION);
	});
});
