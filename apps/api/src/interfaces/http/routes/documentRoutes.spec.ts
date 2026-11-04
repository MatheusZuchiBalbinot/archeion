import { afterEach, describe, expect, it } from 'vitest';

import {
	API_PATHS,
	documentBatchSchema,
	documentPageSchema,
	documentsPendingSchema,
	fileFieldsResponseSchema,
	fileFieldsSchema,
	fillApiPath,
	type DocumentPage,
} from '@archeion/shared';

import type { AssistantModel } from '../../../application/ai/assistantModel';
import { buildStartupTasks } from '../../../composition';
import { createApiActions, errorCodeOf, type ApiActions, type Person } from '../../../test/apiActions';
import { buildTestApp, type TestApp } from '../../../test/buildTestApp';
import { SAMPLE_FILES } from '../../../test/sampleFiles';

const BILL_TEXT = new TextEncoder().encode('Conta de luz\nEnel\nVencimento 20/10/2026\nTotal R$ 512,34\n');
const RENT_TEXT = new TextEncoder().encode('Recibo de aluguel\nImobiliária Lar\nOutubro de 2026\nR$ 2.100,00\n');

// Answers by the file in the message, as the model would read it; no provider is called.
const FIELDS_BY_FILE: Readonly<Record<string, string>> = {
	'luz.txt': '{"documentKind":"bill","amount":512.34,"currency":"BRL","documentDate":"2026-10-05","dueDate":"2026-10-20","counterparty":"Enel"}',
	'aluguel.txt':
		'{"documentKind":"receipt","amount":2100,"currency":"BRL","documentDate":"2026-09-30","dueDate":null,"counterparty":"Imobiliária Lar"}',
};

const fieldsModel: AssistantModel = {
	isAvailable: true,
	async converse(request) {
		const message = request.messages[0]?.content ?? '';
		const fileName = Object.keys(FIELDS_BY_FILE).find((name) => message.includes(`"${name}"`)) ?? '';

		return { text: FIELDS_BY_FILE[fileName] ?? 'I cannot read this.', toolCalls: [], tokens: { inputTokens: 0, outputTokens: 0 } };
	},
};

describe('document fields', () => {
	let testApp: TestApp;
	let actions: ApiActions;

	afterEach(async () => {
		await testApp.close();
	});

	async function start(): Promise<Person> {
		testApp = await buildTestApp({}, fieldsModel);
		actions = createApiActions(testApp);

		return actions.signInPerson('ana@example.com');
	}

	async function indexAll(): Promise<void> {
		const tasks = buildStartupTasks({ pool: testApp.database.pool, storage: testApp.storage.storage, contentSigner: testApp.storage.signer });

		await tasks.indexUnreadContents();
	}

	async function listDocuments(person: Person, query = ''): Promise<DocumentPage> {
		return documentPageSchema.parse((await actions.send(person, 'GET', `${API_PATHS.documents}${query}`)).json());
	}

	it('reads a document’s fields on request, keeps them, and lists the documents filtered and sorted', async () => {
		const ana = await start();
		const bill = await actions.uploadFile(ana, ana.rootFolderId, 'luz.txt', BILL_TEXT);
		const rent = await actions.uploadFile(ana, ana.rootFolderId, 'aluguel.txt', RENT_TEXT);
		const fieldsPath = (fileId: string): string => fillApiPath(API_PATHS.fileFields, { fileId });

		await indexAll();

		expect(fileFieldsResponseSchema.parse((await actions.send(ana, 'GET', fieldsPath(bill.id))).json()).fields).toBeNull();

		const read = fileFieldsSchema.parse((await actions.send(ana, 'POST', fieldsPath(bill.id))).json());

		expect(read).toMatchObject({ documentKind: 'bill', amountCents: 51_234, currency: 'BRL', documentDate: '2026-10-05', counterparty: 'Enel' });
		await actions.send(ana, 'POST', fieldsPath(rent.id));

		const byDate = await listDocuments(ana);

		expect(byDate.items.map((entry) => entry.item.node.name)).toEqual(['luz.txt', 'aluguel.txt']);
		expect((await listDocuments(ana, '?sort=amount')).items.map((entry) => entry.item.node.name)).toEqual(['aluguel.txt', 'luz.txt']);
		expect((await listDocuments(ana, '?month=2026-10')).items.map((entry) => entry.item.node.name)).toEqual(['luz.txt']);
		expect((await listDocuments(ana, '?kind=receipt')).items.map((entry) => entry.item.node.name)).toEqual(['aluguel.txt']);
		expect((await listDocuments(ana, '?minAmountCents=100000')).items.map((entry) => entry.item.node.name)).toEqual(['aluguel.txt']);

		const firstPage = await listDocuments(ana, '?sort=amount&limit=1');
		const secondPage = await listDocuments(ana, `?sort=amount&limit=1&cursor=${firstPage.nextCursor ?? ''}`);

		expect(secondPage.items.map((entry) => entry.item.node.name)).toEqual(['luz.txt']);
		// A cursor of one order is no good for the other.
		expect((await actions.send(ana, 'GET', `${API_PATHS.documents}?sort=date&cursor=${firstPage.nextCursor ?? ''}`)).statusCode).toBe(400);
	});

	it('reads the files that look like documents a batch at a time, leaving the others and the ones the model could not read', async () => {
		const ana = await start();

		await actions.uploadFile(ana, ana.rootFolderId, 'luz.txt', BILL_TEXT);
		await actions.uploadFile(ana, ana.rootFolderId, 'aluguel.txt', RENT_TEXT);
		await actions.uploadFile(ana, ana.rootFolderId, 'mercado.txt', new TextEncoder().encode('Lista: arroz, feijão, café\n'));
		await actions.uploadFile(ana, ana.rootFolderId, 'boleto.txt', new TextEncoder().encode('Boleto ilegível\n'));
		await indexAll();

		const pending = await actions.send(ana, 'GET', API_PATHS.documentsPending);

		// The shopping list has none of a document's words.
		expect(documentsPendingSchema.parse(pending.json())).toEqual({ count: 3 });

		const batch = documentBatchSchema.parse((await actions.send(ana, 'POST', API_PATHS.documentsRead)).json());

		expect(batch).toEqual({ read: 2, failed: 1, remaining: 1 });
		expect((await listDocuments(ana)).items.map((entry) => entry.item.node.name).toSorted()).toEqual(['aluguel.txt', 'luz.txt']);
	});

	it('says when there is no text to read, keeps fields to their owner, and drops them with a new version', async () => {
		const ana = await start();
		const bruno = await actions.signInPerson('bruno@example.com');
		const bill = await actions.uploadFile(ana, ana.rootFolderId, 'luz.txt', BILL_TEXT);
		const photo = await actions.uploadFile(ana, ana.rootFolderId, 'foto.png', SAMPLE_FILES.png);
		const fieldsPath = fillApiPath(API_PATHS.fileFields, { fileId: bill.id });

		await indexAll();

		expect(errorCodeOf(await actions.send(ana, 'POST', fillApiPath(API_PATHS.fileFields, { fileId: photo.id })))).toBe('nothing_to_read');
		expect((await actions.send(bruno, 'POST', fieldsPath)).statusCode).toBe(404);
		expect((await actions.send(bruno, 'GET', fieldsPath)).statusCode).toBe(404);

		await actions.send(ana, 'POST', fieldsPath);
		await actions.uploadFile(ana, ana.rootFolderId, 'luz.txt', BILL_TEXT, 'replace');

		expect(fileFieldsResponseSchema.parse((await actions.send(ana, 'GET', fieldsPath)).json()).fields).toBeNull();
		expect((await listDocuments(ana)).items).toEqual([]);
	});
});
