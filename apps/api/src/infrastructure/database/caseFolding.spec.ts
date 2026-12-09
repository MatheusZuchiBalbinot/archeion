import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { API_PATHS, locatedNodePageSchema } from '@archeion/shared';

import { createApiActions, type ApiActions, type Person } from '../../test/apiActions';
import { buildTestApp, type TestApp } from '../../test/buildTestApp';
import { createDatabase } from './database';
import { createNodeRepository } from './drizzleNodeRepository';
import { toNodeId, toUserId } from './rowMapping';

// Letters JavaScript folds otherwise than the database does: 'İ' keeps a combining dot, and a final
// 'Σ' becomes 'ς' in JavaScript and 'σ' in the database.
const TURKISH = 'İstanbul 2026';
const GREEK = 'ΣΊΣΥΦΟΣ';

describe('names compared without case, the way the database folds it', () => {
	let testApp: TestApp;
	let actions: ApiActions;
	let ana: Person;

	beforeEach(async () => {
		testApp = await buildTestApp();
		actions = createApiActions(testApp);
		ana = await actions.signInPerson('ana@example.com');
		await actions.createFolder(ana, ana.rootFolderId, TURKISH);
		await actions.createFolder(ana, ana.rootFolderId, GREEK);
	});

	afterEach(async () => {
		await testApp.close();
	});

	async function searchNames(text: string): Promise<ReadonlyArray<string>> {
		const response = await actions.send(ana, 'GET', `${API_PATHS.search}?q=${encodeURIComponent(text)}`);

		return locatedNodePageSchema.parse(response.json()).items.map((item) => item.node.name);
	}

	it.each([
		['İst', TURKISH],
		['σίσυφοσ', GREEK],
		[GREEK, GREEK],
	])('finds the name by a piece of it typed as "%s"', async (typed, name) => {
		expect(await searchNames(typed)).toContain(name);
	});

	// Exactly as the unique index has it: 'σίσυφος', with its final 'ς' already lowercase, is another
	// name to the database, and the index would take it beside 'ΣΊΣΥΦΟΣ'.
	it('takes a name as taken exactly when the unique index would refuse it', async () => {
		const nodes = createNodeRepository(createDatabase(testApp.database.pool));
		const candidates = ['İSTANBUL 2026', 'Σίσυφοσ', 'σίσυφος', 'Livre'];
		const taken = await nodes.findTakenNames(toUserId(ana.id), toNodeId(ana.rootFolderId), candidates);

		expect([...taken].sort()).toEqual(['Σίσυφοσ', 'İSTANBUL 2026'].sort());
	});
});
