import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { buildTestApp, type TestApp } from '../../test/buildTestApp';

// Kept in the repository, so a change to a route's shape shows in review as a change to the contract.
const CONTRACT_FILE = '../../../openapi.json';

describe('the OpenAPI contract', () => {
	let testApp: TestApp;

	beforeEach(async () => {
		testApp = await buildTestApp();
	});

	afterEach(async () => {
		await testApp.close();
	});

	// After changing a route, `pnpm openapi` writes the new contract.
	it('matches the routes the app serves', async () => {
		await testApp.app.ready();

		await expect(`${JSON.stringify(testApp.app.swagger(), null, '\t')}\n`).toMatchFileSnapshot(CONTRACT_FILE);
	});
});
