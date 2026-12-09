import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { API_PATHS } from '@archeion/shared';

import { createApiActions, type ApiActions, type Person } from '../../../test/apiActions';
import { buildTestApp, type TestApp } from '../../../test/buildTestApp';
import { SAMPLE_FILES } from '../../../test/sampleFiles';

describe('product events', () => {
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

	function productEvents(): ReadonlyArray<Record<string, unknown>> {
		return testApp.readLogs().filter((line) => line['msg'] === 'product event');
	}

	it('logs what is done, never the names, the words searched nor the email', async () => {
		await actions.uploadFile(ana, ana.rootFolderId, 'contrato secreto.pdf', SAMPLE_FILES.pdf);
		// The upload's is counted from its event, by the worker.
		await testApp.deliverEvents();
		await actions.send(ana, 'GET', `${API_PATHS.search}?q=secreto`);
		await actions.askAssistant(ana, 'Oi');

		expect(productEvents()).toEqual([
			expect.objectContaining({
				event: 'file_uploaded',
				category: 'document',
				size_bucket: 'under_1mb',
				by_link: false,
			}),
			expect.objectContaining({ event: 'search_performed', scope: 'name', has_results: true }),
			expect.objectContaining({ event: 'ai_request_failed', code: 'assistant_unavailable' }),
		]);
		expect(JSON.stringify(productEvents())).not.toMatch(/secreto|ana@example\.com/);
	});
});
