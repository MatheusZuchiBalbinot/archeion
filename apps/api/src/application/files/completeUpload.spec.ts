import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { API_PATHS, fillPath, nodeActivitySchema, nodeIdSchema, uploadTicketSchema, userIdSchema, type UploadTicket } from '@archeion/shared';

import { buildRepositories } from '../../composition/repositories';
import { FILE_TYPE_POLICY } from '../../constants/archeion';
import { createDatabase } from '../../infrastructure/database/database';
import { createApiActions, type ApiActions, type Person } from '../../test/apiActions';
import { buildTestApp, QUIET_FAILURE_LOG, type TestApp } from '../../test/buildTestApp';
import { SAMPLE_FILES } from '../../test/sampleFiles';
import { buildOrganizeUpload, type OrganizeUpload } from '../rules/organizeUpload';
import type { ProductEvents } from '../shared/productEvents';
import { buildCompleteUpload, type CompleteUpload, type CompleteUploadInput } from './completeUpload';
import type { FileStorage } from './fileStorage';
import type { UploadRepository } from './uploadRepository';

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

	type Overrides = { readonly organize?: OrganizeUpload; readonly wrapUploads?: (uploads: UploadRepository) => UploadRepository };

	function buildWith(storage: FileStorage, overrides: Overrides = {}): CompleteUpload {
		const repositories = buildRepositories(createDatabase(testApp.database.pool));
		const { events, rules, nodes } = repositories;
		const uploads = overrides.wrapUploads?.(repositories.uploads) ?? repositories.uploads;
		const organize = overrides.organize ?? buildOrganizeUpload({ rules, nodes, events });
		const dependencies = { uploads, storage, organize, productEvents: NO_PRODUCT_EVENTS, failureLog: QUIET_FAILURE_LOG };

		return buildCompleteUpload({ ...dependencies, fileTypes: FILE_TYPE_POLICY.knownOnly });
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

		const overrides: Overrides = { organize: brokenRules };

		await expect(buildWith(testApp.storage.storage, overrides)(input)).rejects.toThrow('rules are down');
	});

	it('keeps the file’s first history line when the process stops right after publishing it', async () => {
		const input = await sentUpload();

		// The file is ready and committed, and the API stops before the next step.
		function stopAfterMarkReady(uploads: UploadRepository): UploadRepository {
			return {
				...uploads,
				markReady: async (markInput) => {
					await uploads.markReady(markInput);

					throw new Error('the process stopped');
				},
			};
		}

		const overrides: Overrides = { wrapUploads: stopAfterMarkReady };

		// Read as a completion another request made: the file is ready, and the answer is that file.
		expect((await buildWith(testApp.storage.storage, overrides)(input)).id).toBe(input.uploadId);

		const response = await actions.send(ana, 'GET', fillPath(API_PATHS.nodeActivity, { nodeId: input.uploadId }));

		expect(nodeActivitySchema.parse(response.json()).items.map((event) => event.kind)).toEqual(['created']);
	});
});
