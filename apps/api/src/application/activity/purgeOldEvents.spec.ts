import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { API_PATHS, fillPath } from '@archeion/shared';

import { ACCOUNT_EMAIL_KIND, UNCONFIRMED_ACCOUNT_DAYS } from '../../constants/archeion';
import { createDatabase } from '../../infrastructure/database/database';
import { createAccountLinks } from '../../infrastructure/database/drizzleAccountLinks';
import { createAccountRepository } from '../../infrastructure/database/drizzleAccountRepository';
import { createAlbumOpeningPurge } from '../../infrastructure/database/drizzleAlbumLinkRepository';
import { createAssistantConversations } from '../../infrastructure/database/drizzleAssistantConversations';
import { createFailedSignInPurge } from '../../infrastructure/database/drizzleAuditLog';
import { createDomainEventPurge } from '../../infrastructure/database/drizzleDomainEventPurge';
import {
	createFailedPasswordTries,
	type FailedPasswordTries,
} from '../../infrastructure/database/drizzleFailedPasswordTries';
import { createNodeEventLog } from '../../infrastructure/database/drizzleNodeEventLog';
import { createApiActions, type ApiActions, type Person } from '../../test/apiActions';
import { buildTestApp, SAME_ORIGIN, type TestApp } from '../../test/buildTestApp';
import { SAMPLE_FILES } from '../../test/sampleFiles';
import {
	ACCESS_RETENTION_DAYS,
	buildPurgeOldEvents,
	CHANGE_RETENTION_DAYS,
	DOMAIN_EVENT_RETENTION_DAYS,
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
			history: createNodeEventLog(database),
			albumOpenings: createAlbumOpeningPurge(database),
			failedSignIns: createFailedSignInPurge(database),
			failedPasswordTries: passwordTries,
			assistantConversations: createAssistantConversations(database),
			accountLinks: createAccountLinks(database),
			accounts: createAccountRepository(database),
			domainEvents: createDomainEventPurge(database),
		};

		purgeOldEvents = buildPurgeOldEvents(historyPurges);
	});

	afterEach(async () => {
		await testApp.close();
	});

	async function age(kind: string, days: number): Promise<void> {
		await testApp.database.pool.query(
			`update node_events set created_at = now() - make_interval(days => $1) where kind = $2`,
			[days, kind],
		);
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

	it('deletes the domain events past their retention, with the deliveries left of them', async () => {
		const pool = testApp.database.pool;

		await actions.uploadFile(ana, ana.rootFolderId, 'relatório.pdf', SAMPLE_FILES.pdf);
		await pool.query(
			`update domain_events set occurred_at = now() - make_interval(days => $1) where type = 'file_uploaded'`,
			[DOMAIN_EVENT_RETENTION_DAYS + 1],
		);
		await actions.createFolder(ana, ana.rootFolderId, 'Viagem');
		await purgeOldEvents(new Date());

		const types = await pool.query<{ type: string }>('select type from domain_events');
		const deliveries = await pool.query('select 1 from event_deliveries');

		expect(types.rows.map((row) => row.type)).toContain('folder_created');
		expect(types.rows.map((row) => row.type)).not.toContain('file_uploaded');
		expect(deliveries.rowCount).toBe(0);
	});

	it('deletes the failed sign-ins past the retention of accesses, and keeps the rest of the trail', async () => {
		const pool = testApp.database.pool;

		await pool.query(
			`insert into audit_events (action, request_id, client_network, occurred_at) values ('sign_in_failed', 'old', '198.51.100.0/24', now() - make_interval(days => $1))`,
			[ACCESS_RETENTION_DAYS + 1],
		);
		await pool.query(
			`insert into audit_events (action, request_id, client_network) values ('sign_in_failed', 'new', '198.51.100.0/24')`,
		);

		await purgeOldEvents(new Date());

		const left = await pool.query<{ request_id: string }>(
			`select request_id from audit_events where action = 'sign_in_failed'`,
		);
		const signIns = await pool.query(`select 1 from audit_events where action = 'sign_in'`);

		expect(left.rows.map((row) => row.request_id)).toEqual(['new']);
		expect(signIns.rowCount).toBeGreaterThan(0);
	});

	it('deletes the counts of wrong link passwords once they are past any window', async () => {
		await passwordTries.add('digest-of-an-address', 60);
		await testApp.database.pool.query(
			'update failed_password_tries set window_start = now() - make_interval(days => $1)',
			[PASSWORD_TRIES_RETENTION_DAYS + 1],
		);
		await passwordTries.add('digest-of-a-link', 3600);

		expect(await purgeOldEvents(new Date())).toBe(1);
		expect(await passwordTries.count('digest-of-a-link', 3600)).toBe(1);
	});

	it('counts a wrong password with the count it made, and forgets a key at once when asked', async () => {
		expect(await passwordTries.add('digest-of-an-account', 900)).toBe(1);
		expect(await passwordTries.add('digest-of-an-account', 900)).toBe(2);

		await passwordTries.clear('digest-of-an-account');

		expect(await passwordTries.count('digest-of-an-account', 900)).toBe(0);
	});

	describe('accounts that never opened', () => {
		async function signUp(email: string): Promise<void> {
			const payload = { email, password: 'correct horse battery staple', language: 'en' };

			await testApp.app.inject({ method: 'POST', url: API_PATHS.signUp, headers: SAME_ORIGIN, payload });
			await testApp.mailer.take(email, ACCOUNT_EMAIL_KIND.confirm_email);
		}

		async function ageAccounts(days: number): Promise<void> {
			await testApp.database.pool.query(
				'update users set created_at = now() - make_interval(days => $1) where email_verified_at is null',
				[days],
			);
		}

		async function emailsLeft(): Promise<ReadonlyArray<string>> {
			const result = await testApp.database.pool.query<{ email: string }>(
				'select email from users where email is not null order by email',
			);

			return result.rows.map((row) => row.email);
		}

		it('go once the address waited past its days, freeing it for whoever owns it', async () => {
			await signUp('squatted@example.com');
			await signUp('recent@example.com');
			await testApp.database.pool.query(
				`update users set created_at = now() - make_interval(days => $1) where email = 'squatted@example.com'`,
				[UNCONFIRMED_ACCOUNT_DAYS + 1],
			);

			await purgeOldEvents(new Date());

			expect(await emailsLeft()).toEqual(['ana@example.com', 'recent@example.com']);

			const links = await testApp.database.pool.query('select 1 from account_links');
			const roots = await testApp.database.pool.query('select 1 from nodes where parent_id is null');

			expect(links.rowCount).toBe(1);
			expect(roots.rowCount).toBe(2);
		});

		it('never take an account that was confirmed, however old', async () => {
			await testApp.database.pool.query(`update users set created_at = now() - interval '1 year'`);

			await purgeOldEvents(new Date());

			expect(await emailsLeft()).toEqual(['ana@example.com']);
		});

		it('leave alone an account never confirmed that holds anything more than its root', async () => {
			await signUp('odd@example.com');
			await testApp.database.pool.query(
				`insert into nodes (owner_id, parent_id, kind, name) select u.id, n.id, 'folder', 'Algo' from users u join nodes n on n.owner_id = u.id and n.parent_id is null where u.email = 'odd@example.com'`,
			);
			await ageAccounts(UNCONFIRMED_ACCOUNT_DAYS + 1);

			await purgeOldEvents(new Date());

			expect(await emailsLeft()).toContain('odd@example.com');
		});
	});

	it('deletes the links of the account emails once they expire', async () => {
		await testApp.app.inject({
			method: 'POST',
			url: API_PATHS.passwordResetRequest,
			headers: SAME_ORIGIN,
			payload: { email: 'ana@example.com', language: 'en' },
		});
		await testApp.mailer.take('ana@example.com', ACCOUNT_EMAIL_KIND.reset_password);
		await testApp.database.pool.query(`update account_links set expires_at = now() - interval '1 second'`);

		expect(await purgeOldEvents(new Date())).toBeGreaterThanOrEqual(1);
		expect((await testApp.database.pool.query('select 1 from account_links')).rowCount).toBe(0);
	});
});
