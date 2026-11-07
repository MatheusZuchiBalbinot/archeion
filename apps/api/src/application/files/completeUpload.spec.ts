import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { API_PATHS, nodeIdSchema, uploadTicketSchema, userIdSchema, type UploadTicket } from '@archeion/shared';

import { buildRepositories } from '../../composition/repositories';
import { createDatabase } from '../../infrastructure/database/database';
import { createApiActions, type ApiActions, type Person } from '../../test/apiActions';
import { buildTestApp, QUIET_FAILURE_LOG, type TestApp } from '../../test/buildTestApp';
import { SAMPLE_FILES } from '../../test/sampleFiles';
import { buildOrganizeUpload, type OrganizeUpload } from '../rules/organizeUpload';
import type { ProductEvents } from '../shared/productEvents';
import { buildCompleteUpload, type CompleteUpload, type CompleteUploadInput } from './completeUpload';
import type { FileStorage } from './fileStorage';

const NO_PRODUCT_EVENTS: ProductEvents = { record: () => undefined };

// The completion against storage that misbehaves in ways the real one cannot be made to on cue.
describe('completeUpload when the storage misbehaves', () => {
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

	function buildWith(storage: FileStorage, organizeOverride: OrganizeUpload | null = null): CompleteUpload {
		const { uploads, events, rules, nodes } = buildRepositories(createDatabase(testApp.database.pool));
		const organize = organizeOverride ?? buildOrganizeUpload({ rules, nodes, events });

		return buildCompleteUpload({ uploads, storage, events, organize, productEvents: NO_PRODUCT_EVENTS, failureLog: QUIET_FAILURE_LOG });
	}

	// A ticket and the bytes sent to storage, waiting for the check.
	async function sentUpload(): Promise<CompleteUploadInput> {
		const payload = { parentId: ana.rootFolderId, name: 'relatório.pdf', sizeBytes: SAMPLE_FILES.pdf.length };
		const response = await actions.send(ana, 'POST', API_PATHS.uploads, payload);
		const ticket: UploadTicket = uploadTicketSchema.parse(response.json());

		await testApp.storage.postToStorage(ticket, SAMPLE_FILES.pdf);

		return { ownerId: userIdSchema.parse(ana.id), uploadId: nodeIdSchema.parse(ticket.uploadId), source: 'owner' };
	}

	it('answers a completion overtaken by another one with the file the other published', async () => {
		const input = await sentUpload();
		const realStorage = testApp.storage.storage;
		const other = buildWith(realStorage);
		// The other completion runs to its end, pending object deleted, while this one is still checking.
		const overtaken: FileStorage = {
			...realStorage,
			getPendingSize: async (storageKey) => {
				await other(input);

				return realStorage.getPendingSize(storageKey);
			},
		};

		const file = await buildWith(overtaken)(input);

		expect(file.id).toBe(input.uploadId);
		expect(await actions.listNames(ana, ana.rootFolderId)).toEqual(['file:relatório.pdf']);
		expect((await actions.readUsage(ana)).usedBytes).toBe(SAMPLE_FILES.pdf.length);
	});

	it('leaves the upload pending when publishing fails, and a later try publishes it', async () => {
		const input = await sentUpload();
		const failingStorage: FileStorage = { ...testApp.storage.storage, publish: () => Promise.reject(new Error('storage is down')) };

		await expect(buildWith(failingStorage)(input)).rejects.toThrow('storage is down');

		// Nothing turned ready without its object: the bytes are still only reserved.
		expect(await actions.listNames(ana, ana.rootFolderId)).toEqual([]);
		expect(await actions.readUsage(ana)).toMatchObject({ usedBytes: 0, reservedBytes: SAMPLE_FILES.pdf.length });

		const file = await buildWith(testApp.storage.storage)(input);

		expect(await testApp.storage.readPublished(file.storageKey)).not.toBeNull();
		expect(await actions.readUsage(ana)).toMatchObject({ usedBytes: SAMPLE_FILES.pdf.length, reservedBytes: 0 });
	});

	// Only a completion overtaken by another is answered with the file: a step after publishing that
	// fails says so, and reaches the logs.
	it('fails when a step after publishing fails, though the file is published', async () => {
		const input = await sentUpload();
		const brokenRules: OrganizeUpload = () => Promise.reject(new Error('rules are down'));

		await expect(buildWith(testApp.storage.storage, brokenRules)(input)).rejects.toThrow('rules are down');
	});
});
