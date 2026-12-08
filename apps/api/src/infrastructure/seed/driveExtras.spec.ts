import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { NodeId } from '@archeion/shared';

import { buildAppServices } from '../../composition';
import { FILE_TYPE_POLICY } from '../../constants/archeion';
import { QUIET_FAILURE_LOG } from '../../test/buildTestApp';
import { createRecordingAccountMailer } from '../../test/recordingAccountMailer';
import { createTestDatabase, type TestDatabase } from '../../test/testDatabase';
import { createTestStorage } from '../../test/testStorage';
import { unavailableAssistantModel } from '../ai/unavailableAssistantModel';
import { createDatabase } from '../database/database';
import { createLocalAccounts } from '../database/drizzleLocalAccounts';
import { createArgon2PasswordHasher } from '../security/argon2PasswordHasher';
import { SAMPLE_DRIVE, SAMPLE_ROOT_FILES } from './driveContent';
import { writeDriveExtras, type ExtrasWriter } from './driveExtras';
import { writeFiles, writeFolders } from './sampleDrive';

const LISBON_PHOTOS = 4;

let database: TestDatabase;
let writer: ExtrasWriter;

function idOf(name: string): NodeId {
	const id = writer.made.get(name);

	if (id === undefined) {
		throw new Error(`No item named ${name}`);
	}

	return id;
}

beforeAll(async () => {
	database = await createTestDatabase();
	const storage = createTestStorage();
	const services = buildAppServices({
		pool: database.pool,
		mailer: createRecordingAccountMailer(),
		passwords: createArgon2PasswordHasher(),
		storage: storage.storage,
		signer: storage.signer,
		assistantModel: unavailableAssistantModel,
		productEvents: { record: () => undefined },
		failureLog: QUIET_FAILURE_LOG,
		fileTypes: FILE_TYPE_POLICY.knownOnly,
	});
	const accounts = createLocalAccounts(createDatabase(database.pool));
	const owner = await accounts.ensure('ana@example.com', 'a hash nobody checks here');

	writer = { services, ownerId: owner.id, rootFolderId: owner.rootFolderId, made: new Map(), ages: new Map() };
	await writeFolders(writer, owner.rootFolderId, SAMPLE_DRIVE);
	await writeFiles(writer, owner.rootFolderId, SAMPLE_ROOT_FILES);
	await writeDriveExtras(writer);
});

afterAll(async () => {
	await database.drop();
});

describe('writeDriveExtras', () => {
	it('makes a collection of the Lisbon photos, with a cover, shared as an album', async () => {
		const collections = await writer.services.manageCollections.list(writer.ownerId);
		const lisbon = collections.find((collection) => collection.name === 'Lisboa 2025');

		if (lisbon === undefined) {
			throw new Error('No collection named Lisboa 2025');
		}

		expect(lisbon).toMatchObject({ itemCount: LISBON_PHOTOS, coverNodeId: expect.any(String) });

		const links = await writer.services.manageAlbumLinks.list({ ownerId: writer.ownerId, collectionId: lisbon.id });

		expect(links).toHaveLength(1);
	});

	it('writes a note on the lease', async () => {
		const notes = await writer.services.manageNotes.list({ ownerId: writer.ownerId, nodeId: idOf('Contrato de aluguel.pdf') });

		expect(notes).toHaveLength(1);
	});
});
