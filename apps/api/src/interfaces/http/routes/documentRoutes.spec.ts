import { afterEach, describe, expect, it } from 'vitest';

import {
	API_PATHS,
	documentBatchSchema,
	documentPageSchema,
	documentsPendingSchema,
	documentSummarySchema,
	fileFieldsResponseSchema,
	fileFieldsSchema,
	fillPath,
	MAX_AI_REQUESTS_PER_DAY,
	type DocumentPage,
} from '@archeion/shared';

import type { AssistantModel } from '../../../application/ai/assistantModel';
import { buildWorkerTasks } from '../../../composition/workerTasks';
import { AssistantFailedError } from '../../../domain/errors';
import { createApiActions, errorCodeOf, type ApiActions, type Person } from '../../../test/apiActions';
import { buildTestApp, QUIET_FAILURE_LOG, type TestApp } from '../../../test/buildTestApp';
import { SAMPLE_FILES } from '../../../test/sampleFiles';

const BILL_TEXT = new TextEncoder().encode('Conta de luz\nEnel\nVencimento 20/10/2026\nTotal R$ 512,34\n');
const RENT_TEXT = new TextEncoder().encode('Recibo de aluguel\nImobiliária Lar\nOutubro de 2026\nR$ 2.100,00\n');

// Answers by the file in the message, as the model would read it; no provider is called.
const FIELDS_BY_FILE: Readonly<Record<string, string>> = {
	'luz.txt': '{"documentKind":"bill","amount":512.34,"currency":"BRL","documentDate":"2026-10-05","dueDate":"2026-10-20","counterparty":"Enel"}',
	'aluguel.txt':
		'{"documentKind":"receipt","amount":2100,"currency":"BRL","documentDate":"2026-09-30","dueDate":null,"counterparty":"Imobiliária Lar"}',
};

// A file the provider fails on, as a provider that is down or over its limits.
const FAILING_FILE = 'falha.txt';
// Which files the model was asked about, in order.
const asked: string[] = [];

const fieldsModel: AssistantModel = {
	isAvailable: true,
	async converse(request) {
		const message = request.messages[0]?.content ?? '';
		const fileName = [...Object.keys(FIELDS_BY_FILE), FAILING_FILE, 'boleto.txt'].find((name) => message.includes(`"${name}"`)) ?? '';

		asked.push(fileName);

		if (fileName === FAILING_FILE) {
			throw new AssistantFailedError('The model provider failed (529)');
		}

		return {
			text: FIELDS_BY_FILE[fileName] ?? 'I cannot read this.',
			ending: 'answered',
			transcript: [],
			toolCalls: [],
			tokens: { inputTokens: 0, outputTokens: 0 },
		};
	},
};

describe('document fields', () => {
	let testApp: TestApp;
	let actions: ApiActions;

	afterEach(async () => {
		await testApp.close();
		asked.length = 0;
	});

	async function start(): Promise<Person> {
		testApp = await buildTestApp({}, fieldsModel);
		actions = createApiActions(testApp);

		return actions.signInPerson('ana@example.com');
	}

	async function indexAll(): Promise<void> {
		const tasks = buildWorkerTasks({
			pool: testApp.database.pool,
			storage: testApp.storage.storage,
			contentSigner: testApp.storage.signer,
			failureLog: QUIET_FAILURE_LOG,
		});

		await tasks.indexUnreadContents();
	}

	async function listDocuments(person: Person, query = ''): Promise<DocumentPage> {
		return documentPageSchema.parse((await actions.send(person, 'GET', `${API_PATHS.documents}${query}`)).json());
	}

	it('reads a document’s fields on request, keeps them, and lists the documents filtered and sorted', async () => {
		const ana = await start();
		const bill = await actions.uploadFile(ana, ana.rootFolderId, 'luz.txt', BILL_TEXT);
		const rent = await actions.uploadFile(ana, ana.rootFolderId, 'aluguel.txt', RENT_TEXT);
		const fieldsPath = (fileId: string): string => fillPath(API_PATHS.fileFields, { fileId });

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

		// The nearest due date first, the ones without one last; a party matched without accents or case.
		expect((await listDocuments(ana, '?sort=due')).items.map((entry) => entry.item.node.name)).toEqual(['luz.txt', 'aluguel.txt']);
		expect((await listDocuments(ana, `?counterparty=${encodeURIComponent('IMOBILIARIA lar')}`)).items.map((entry) => entry.item.node.name)).toEqual([
			'aluguel.txt',
		]);
		// Its due date is in the past: nothing falls due in the next days.
		expect((await listDocuments(ana, '?dueWithinDays=30')).items).toEqual([]);

		const summary = documentSummarySchema.parse((await actions.send(ana, 'GET', API_PATHS.documentsSummary)).json());
		const firstMonth = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() - 11, 1)).toISOString().slice(0, 7);
		const spent = [
			{ month: '2026-09', currency: 'BRL', amountCents: 210_000 },
			{ month: '2026-10', currency: 'BRL', amountCents: 51_234 },
		].filter((entry) => entry.month >= firstMonth);

		expect(summary).toEqual({ count: 2, totals: [{ currency: 'BRL', amountCents: 261_234 }], spentByMonth: spent });

		const receipts = documentSummarySchema.parse((await actions.send(ana, 'GET', `${API_PATHS.documentsSummary}?kind=receipt`)).json());

		expect(receipts.totals).toEqual([{ currency: 'BRL', amountCents: 210_000 }]);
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

		expect(batch).toEqual({ read: 2, failed: 1, remaining: 0 });
		expect((await listDocuments(ana)).items.map((entry) => entry.item.node.name).toSorted()).toEqual(['aluguel.txt', 'luz.txt']);

		// Asked again, the file the model could not read is not paid for a second time.
		const again = documentBatchSchema.parse((await actions.send(ana, 'POST', API_PATHS.documentsRead)).json());

		expect(again).toEqual({ read: 0, failed: 0, remaining: 0 });
		expect(asked.filter((name) => name === 'boleto.txt')).toHaveLength(1);
	});

	it('stops the batch at the requests a day allows', async () => {
		const ana = await start();

		await actions.uploadFile(ana, ana.rootFolderId, 'luz.txt', BILL_TEXT);
		await indexAll();
		await testApp.database.pool.query('insert into ai_usage (owner_id, day, requests) values ($1, current_date, $2)', [
			ana.id,
			MAX_AI_REQUESTS_PER_DAY,
		]);

		const response = await actions.send(ana, 'POST', API_PATHS.documentsRead);

		expect(response.statusCode).toBe(429);
		expect(errorCodeOf(response)).toBe('ai_quota_reached');
		expect(asked).toEqual([]);
	});

	it('ends the batch when the provider fails, says so, and still counts the request', async () => {
		const ana = await start();

		await actions.uploadFile(ana, ana.rootFolderId, FAILING_FILE, new TextEncoder().encode('Fatura de outubro\nTotal R$ 80,00\n'));
		await indexAll();

		const response = await actions.send(ana, 'POST', API_PATHS.documentsRead);
		const usage = await testApp.database.pool.query('select requests from ai_usage');
		const failures = testApp.readLogs().filter((line) => line['event'] === 'ai_request_failed');

		expect(response.statusCode).toBe(502);
		expect(errorCodeOf(response)).toBe('assistant_failed');
		expect(usage.rows).toEqual([{ requests: 1 }]);
		expect(failures).toMatchObject([{ code: 'assistant_failed' }]);
		// Not kept as unreadable: once the provider is back, the file is read.
		expect(documentsPendingSchema.parse((await actions.send(ana, 'GET', API_PATHS.documentsPending)).json())).toEqual({ count: 1 });
	});

	it('says when there is no text to read, keeps fields to their owner, and drops them with a new version', async () => {
		const ana = await start();
		const bruno = await actions.signInPerson('bruno@example.com');
		const bill = await actions.uploadFile(ana, ana.rootFolderId, 'luz.txt', BILL_TEXT);
		const photo = await actions.uploadFile(ana, ana.rootFolderId, 'foto.png', SAMPLE_FILES.png);
		const fieldsPath = fillPath(API_PATHS.fileFields, { fileId: bill.id });

		await indexAll();

		expect(errorCodeOf(await actions.send(ana, 'POST', fillPath(API_PATHS.fileFields, { fileId: photo.id })))).toBe('nothing_to_read');
		expect((await actions.send(bruno, 'POST', fieldsPath)).statusCode).toBe(404);
		expect((await actions.send(bruno, 'GET', fieldsPath)).statusCode).toBe(404);

		await actions.send(ana, 'POST', fieldsPath);
		await actions.uploadFile(ana, ana.rootFolderId, 'luz.txt', BILL_TEXT, 'replace');

		expect(fileFieldsResponseSchema.parse((await actions.send(ana, 'GET', fieldsPath)).json()).fields).toBeNull();
		expect((await listDocuments(ana)).items).toEqual([]);
	});
});
