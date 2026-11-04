import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { API_PATHS, fillApiPath, signOutResponseSchema } from '@archeion/shared';

import { createApiActions, errorCodeOf, type ApiActions, type Person } from '../../../test/apiActions';
import { buildTestApp, type TestApp } from '../../../test/buildTestApp';
import { SAMPLE_FILES } from '../../../test/sampleFiles';

const ONE_DAY_SECONDS = 86_400;

describe('deleting the account', () => {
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

	function deleteAccount(person: Person, confirmation: string): ReturnType<ApiActions['send']> {
		return actions.send(person, 'DELETE', API_PATHS.me, { confirmation });
	}

	async function countOwned(table: string, person: Person): Promise<number> {
		const ownerColumn = table === 'sessions' ? 'user_id' : 'owner_id';
		const result = await testApp.database.pool.query(`select count(*)::int as count from ${table} where ${ownerColumn} = $1`, [person.id]);

		return Number(result.rows[0]?.count);
	}

	// A drive with something in every table an owner has rows in.
	async function fillDrive(person: Person): Promise<string> {
		const folder = await actions.createFolder(person, person.rootFolderId, 'Casa');
		const contract = await actions.uploadFile(person, folder.id, 'contrato.pdf', SAMPLE_FILES.pdf);
		const old = await actions.uploadFile(person, person.rootFolderId, 'antigo.pdf', SAMPLE_FILES.pdf);
		const collection = await actions.send(person, 'POST', API_PATHS.collections, { name: 'Papéis' });

		await actions.uploadFile(person, folder.id, 'contrato.pdf', SAMPLE_FILES.pdf, 'replace');
		await actions.send(person, 'POST', fillApiPath(API_PATHS.fileShareLinks, { fileId: contract.id }), { expiresInSeconds: ONE_DAY_SECONDS });
		await actions.send(person, 'POST', fillApiPath(API_PATHS.nodeNotes, { nodeId: contract.id }), { text: 'Renovar em 2027.' });
		await actions.send(person, 'POST', API_PATHS.rules, { nameContains: 'nota', fileType: 'document', destinationId: folder.id });
		await actions.send(person, 'POST', fillApiPath(API_PATHS.nodeTrash, { nodeId: old.id }));
		expect(collection.statusCode).toBe(201);

		return actions.storageKeyOf(contract.id);
	}

	it('asks for the account’s email typed again, and keeps everything when it does not match', async () => {
		await fillDrive(ana);

		const refused = await deleteAccount(ana, 'bruno@example.com');

		expect(refused.statusCode).toBe(400);
		expect(errorCodeOf(refused)).toBe('account_confirmation_mismatch');
		expect(await actions.listNames(ana, ana.rootFolderId)).toEqual(['folder:Casa']);
	});

	it('deletes every row and object of the owner, ends the session and keeps the trail without the email', async () => {
		const bruno = await actions.signInPerson('bruno@example.com');
		const contractKey = await fillDrive(ana);

		await fillDrive(bruno);

		const response = await deleteAccount(ana, '  ANA@example.com ');

		expect(response.statusCode).toBe(200);
		expect(signOutResponseSchema.safeParse(response.json()).success).toBe(true);
		expect(response.headers['set-cookie']).toContain('Max-Age=0');
		expect((await actions.send(ana, 'GET', API_PATHS.me)).statusCode).toBe(401);

		for (const table of [
			'nodes',
			'file_versions',
			'share_links',
			'collections',
			'node_notes',
			'upload_rules',
			'trash_batches',
			'node_events',
			'sessions',
		]) {
			expect({ table, rows: await countOwned(table, ana) }).toEqual({ table, rows: 0 });
		}

		expect(await countOwned('object_deletions', ana)).toBe(0);
		expect(await testApp.storage.readPublished(contractKey)).toBeNull();

		const user = await testApp.database.pool.query('select email, oidc_subject, deleted_at from users where id = $1', [ana.id]);
		const trail = await testApp.database.pool.query(
			"select count(*)::int as count from audit_events where actor_id = $1 and action = 'account_deleted'",
			[ana.id],
		);

		expect(user.rows[0]).toMatchObject({ email: null, oidc_subject: null, deleted_at: expect.any(Date) });
		expect(trail.rows[0]?.count).toBe(1);
		expect(await actions.listNames(bruno, bruno.rootFolderId)).toEqual(['folder:Casa']);
	});

	it('lets the same person sign in again later, to a new and empty account', async () => {
		await fillDrive(ana);
		await deleteAccount(ana, 'ana@example.com');

		const again = await actions.signInPerson('ana@example.com');

		expect(again.id).not.toBe(ana.id);
		expect(await actions.listNames(again, again.rootFolderId)).toEqual([]);
	});
});
