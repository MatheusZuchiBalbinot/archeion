import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { API_PATHS, fillPath, MAX_NOTE_LENGTH, MAX_NOTES_PER_NODE, noteListSchema, noteSchema } from '@archeion/shared';

import { createApiActions, errorCodeOf, type ApiActions, type Person } from '../../../test/apiActions';
import { buildTestApp, type TestApp } from '../../../test/buildTestApp';
import { SAMPLE_FILES } from '../../../test/sampleFiles';

describe('notes', () => {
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

	function notesPath(nodeId: string): string {
		return fillPath(API_PATHS.nodeNotes, { nodeId });
	}

	async function noteTexts(person: Person, nodeId: string): Promise<ReadonlyArray<string>> {
		return noteListSchema
			.parse((await actions.send(person, 'GET', notesPath(nodeId))).json())
			.items.map((note) => note.text);
	}

	it('keeps the owner’s notes on an item, newest first, and deletes one', async () => {
		const contract = await actions.uploadFile(ana, ana.rootFolderId, 'contrato.pdf', SAMPLE_FILES.pdf);
		const first = await actions.send(ana, 'POST', notesPath(contract.id), { text: '  Assinado em 3 de outubro.  ' });

		expect(first.statusCode).toBe(201);
		await actions.send(ana, 'POST', notesPath(contract.id), { text: 'Renovar em setembro de 2027.' });

		expect(await noteTexts(ana, contract.id)).toEqual(['Renovar em setembro de 2027.', 'Assinado em 3 de outubro.']);

		const { id } = noteSchema.parse(first.json());

		expect((await actions.send(ana, 'DELETE', fillPath(API_PATHS.note, { noteId: id }))).statusCode).toBe(204);
		expect(await noteTexts(ana, contract.id)).toEqual(['Renovar em setembro de 2027.']);
	});

	it('refuses an empty or too long note, and stops at the notes an item may have', async () => {
		const folder = await actions.createFolder(ana, ana.rootFolderId, 'Casa');

		expect(errorCodeOf(await actions.send(ana, 'POST', notesPath(folder.id), { text: '   ' }))).toBe(
			'validation_failed',
		);
		expect(
			errorCodeOf(await actions.send(ana, 'POST', notesPath(folder.id), { text: 'x'.repeat(MAX_NOTE_LENGTH + 1) })),
		).toBe('validation_failed');

		await testApp.database.pool.query(
			`insert into node_notes (owner_id, node_id, text) select $1, $2, 'nota' from generate_series(1, $3)`,
			[ana.id, folder.id, MAX_NOTES_PER_NODE],
		);

		expect(errorCodeOf(await actions.send(ana, 'POST', notesPath(folder.id), { text: 'mais uma' }))).toBe('notes_full');
	});

	it('lets only one of two notes sent at once take the last free place', async () => {
		const folder = await actions.createFolder(ana, ana.rootFolderId, 'Casa');
		const fillUpToLast = `insert into node_notes (owner_id, node_id, text) select $1, $2, 'nota' from generate_series(1, $3)`;

		await testApp.database.pool.query(fillUpToLast, [ana.id, folder.id, MAX_NOTES_PER_NODE - 1]);

		const sent = await Promise.all(
			[1, 2, 3].map((index) => actions.send(ana, 'POST', notesPath(folder.id), { text: `nota ${String(index)}` })),
		);
		const statuses = sent.map((response) => response.statusCode).sort((first, second) => first - second);
		const notes = await testApp.database.pool.query(
			'select count(*)::int as count from node_notes where node_id = $1',
			[folder.id],
		);

		expect(statuses).toEqual([201, 409, 409]);
		expect(notes.rows[0]?.count).toBe(MAX_NOTES_PER_NODE);
	});

	it('keeps an item’s notes to its owner, and away while it is in the trash', async () => {
		const bruno = await actions.signInPerson('bruno@example.com');
		const contract = await actions.uploadFile(ana, ana.rootFolderId, 'contrato.pdf', SAMPLE_FILES.pdf);
		const created = noteSchema.parse(
			(await actions.send(ana, 'POST', notesPath(contract.id), { text: 'Só minha.' })).json(),
		);

		expect((await actions.send(bruno, 'GET', notesPath(contract.id))).statusCode).toBe(404);
		expect((await actions.send(bruno, 'POST', notesPath(contract.id), { text: 'x' })).statusCode).toBe(404);
		expect((await actions.send(bruno, 'DELETE', fillPath(API_PATHS.note, { noteId: created.id }))).statusCode).toBe(
			404,
		);

		await actions.send(ana, 'POST', fillPath(API_PATHS.nodeTrash, { nodeId: contract.id }));

		expect((await actions.send(ana, 'GET', notesPath(contract.id))).statusCode).toBe(404);
	});
});
