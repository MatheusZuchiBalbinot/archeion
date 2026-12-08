import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { userIdSchema, type UserId } from '@archeion/shared';

import { NameConflictError } from '../domain/errors';
import { createDatabase } from '../infrastructure/database/database';
import { nodes } from '../infrastructure/database/schema';
import { createApiActions, type Person } from '../test/apiActions';
import { buildTestApp, type TestApp } from '../test/buildTestApp';
import { buildRepositories, type Repositories } from './repositories';

describe('the owner’s transaction', () => {
	let testApp: TestApp;
	let ana: Person;
	let ownerId: UserId;
	let repositories: Repositories;

	beforeEach(async () => {
		testApp = await buildTestApp();
		ana = await createApiActions(testApp).signInPerson('ana@example.com');
		ownerId = userIdSchema.parse(ana.id);
		repositories = buildRepositories(createDatabase(testApp.database.pool));
	});

	afterEach(async () => {
		await testApp.close();
	});

	// Two folders of the same name side by side: the database refuses the second, as it would for any
	// adapter that writes a name.
	async function insertTwice(): Promise<void> {
		const folder = { ownerId, parentId: ana.rootFolderId, kind: 'folder' as const, name: 'Viagem' };

		await createDatabase(testApp.database.pool).insert(nodes).values([folder, folder]);
	}

	it('turns a name taken in a folder into a name conflict, whatever adapter wrote it', async () => {
		await expect(repositories.transact(ownerId, insertTwice)).rejects.toBeInstanceOf(NameConflictError);
	});

	it('leaves any other failure as it is', async () => {
		const failure = new Error('storage down');

		await expect(repositories.transact(ownerId, () => Promise.reject(failure))).rejects.toBe(failure);
	});
});
