import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { API_PATHS, fillApiPath } from '@archeion/shared';

import { createDatabase } from '../../infrastructure/database/database';
import { createAlbumOpeningPurge } from '../../infrastructure/database/drizzleAlbumLinkRepository';
import { createNodeEventLog } from '../../infrastructure/database/drizzleNodeEventLog';
import { createApiActions, type ApiActions, type Person } from '../../test/apiActions';
import { buildTestApp, type TestApp } from '../../test/buildTestApp';
import { SAMPLE_FILES } from '../../test/sampleFiles';
import { ACCESS_RETENTION_DAYS, buildPurgeOldEvents, CHANGE_RETENTION_DAYS, type PurgeOldEvents } from './purgeOldEvents';

describe('purgeOldEvents', () => {
	let testApp: TestApp;
	let actions: ApiActions;
	let ana: Person;
	let purgeOldEvents: PurgeOldEvents;

	beforeEach(async () => {
		testApp = await buildTestApp();
		actions = createApiActions(testApp);
		ana = await actions.signInPerson('ana@example.com');
		const database = createDatabase(testApp.database.pool);

		purgeOldEvents = buildPurgeOldEvents(createNodeEventLog(database), createAlbumOpeningPurge(database));
	});

	afterEach(async () => {
		await testApp.close();
	});

	async function age(kind: string, days: number): Promise<void> {
		await testApp.database.pool.query(`update node_events set created_at = now() - make_interval(days => $1) where kind = $2`, [days, kind]);
	}

	async function kindsLeft(): Promise<ReadonlyArray<string>> {
		const result = await testApp.database.pool.query<{ kind: string }>('select kind from node_events order by kind');

		return result.rows.map((row) => row.kind);
	}

	it('deletes the openings past their retention sooner than the changes', async () => {
		const file = await actions.uploadFile(ana, ana.rootFolderId, 'relatório.pdf', SAMPLE_FILES.pdf);

		await actions.send(ana, 'POST', fillApiPath(API_PATHS.fileAccess, { fileId: file.id }), { kind: 'viewed' });
		await age('viewed', ACCESS_RETENTION_DAYS + 1);
		await age('created', ACCESS_RETENTION_DAYS + 1);

		expect(await purgeOldEvents(new Date())).toBe(1);
		expect(await kindsLeft()).toEqual(['created']);

		await age('created', CHANGE_RETENTION_DAYS + 1);

		expect(await purgeOldEvents(new Date())).toBe(1);
		expect(await kindsLeft()).toEqual([]);
	});
});
