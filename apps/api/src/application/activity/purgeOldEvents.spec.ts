import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { API_PATHS, fillPath } from '@archeion/shared';

import { createDatabase } from '../../infrastructure/database/database';
import { createAlbumOpeningPurge } from '../../infrastructure/database/drizzleAlbumLinkRepository';
import { createAssistantConversations } from '../../infrastructure/database/drizzleAssistantConversations';
import { createFailedSignInPurge } from '../../infrastructure/database/drizzleAuditLog';
import { createFailedPasswordTries, type FailedPasswordTries } from '../../infrastructure/database/drizzleFailedPasswordTries';
import { createNodeEventLog } from '../../infrastructure/database/drizzleNodeEventLog';
import { createApiActions, type ApiActions, type Person } from '../../test/apiActions';
import { buildTestApp, type TestApp } from '../../test/buildTestApp';
import { SAMPLE_FILES } from '../../test/sampleFiles';
import {
	ACCESS_RETENTION_DAYS,
	buildPurgeOldEvents,
	CHANGE_RETENTION_DAYS,
	PASSWORD_TRIES_RETENTION_DAYS,
	type HistoryPurges,
	type PurgeOldEvents,
} from './purgeOldEvents';

describe('purgeOldEvents', () => {
	let testApp: TestApp;
	let actions: ApiActions;
	let ana: Person;
	let purgeOldEvents: PurgeOldEvents;
	let passwordTries: FailedPasswordTries;

	beforeEach(async () => {
		testApp = await buildTestApp();
		actions = createApiActions(testApp);
		ana = await actions.signInPerson('ana@example.com');
		const database = createDatabase(testApp.database.pool);

		passwordTries = createFailedPasswordTries(database);

		const historyPurges: HistoryPurges = {
			events: createNodeEventLog(database),
			albumOpenings: createAlbumOpeningPurge(database),
			failedSignIns: createFailedSignInPurge(database),
			failedPasswordTries: passwordTries,
			assistantConversations: createAssistantConversations(database),
		};

		purgeOldEvents = buildPurgeOldEvents(historyPurges);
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

		await actions.send(ana, 'POST', fillPath(API_PATHS.fileAccess, { fileId: file.id }), { kind: 'viewed' });
		await age('viewed', ACCESS_RETENTION_DAYS + 1);
		await age('created', ACCESS_RETENTION_DAYS + 1);

		expect(await purgeOldEvents(new Date())).toBe(1);
		expect(await kindsLeft()).toEqual(['created']);

		await age('created', CHANGE_RETENTION_DAYS + 1);

		expect(await purgeOldEvents(new Date())).toBe(1);
		expect(await kindsLeft()).toEqual([]);
	});

	it('deletes the failed sign-ins past the retention of accesses, and keeps the rest of the trail', async () => {
		const pool = testApp.database.pool;

		await pool.query(
			`insert into audit_events (action, request_id, client_network, occurred_at) values ('sign_in_failed', 'old', '198.51.100.0/24', now() - make_interval(days => $1))`,
			[ACCESS_RETENTION_DAYS + 1],
		);
		await pool.query(`insert into audit_events (action, request_id, client_network) values ('sign_in_failed', 'new', '198.51.100.0/24')`);

		await purgeOldEvents(new Date());

		const left = await pool.query<{ request_id: string }>(`select request_id from audit_events where action = 'sign_in_failed'`);
		const signIns = await pool.query(`select 1 from audit_events where action = 'sign_in'`);

		expect(left.rows.map((row) => row.request_id)).toEqual(['new']);
		expect(signIns.rowCount).toBeGreaterThan(0);
	});

	it('deletes the counts of wrong link passwords once they are past any window', async () => {
		await passwordTries.add('digest-of-an-address', 60);
		await testApp.database.pool.query('update failed_password_tries set window_start = now() - make_interval(days => $1)', [
			PASSWORD_TRIES_RETENTION_DAYS + 1,
		]);
		await passwordTries.add('digest-of-a-link', 3600);

		expect(await purgeOldEvents(new Date())).toBe(1);
		expect(await passwordTries.count('digest-of-a-link', 3600)).toBe(1);
	});
});
