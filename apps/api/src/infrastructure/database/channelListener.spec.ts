import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { QUIET_FAILURE_LOG } from '../../test/buildTestApp';
import { createTestDatabase, type TestDatabase } from '../../test/testDatabase';
import { listenToChannel, type ChannelListener } from './channelListener';

const CHANNEL = 'archeion_test';
const RELISTEN_DELAY_MS = 20;
const WAIT = { timeout: 5000, interval: 20 };

describe('listenToChannel', () => {
	let database: TestDatabase;
	let listener: ChannelListener | null;
	let heard: Array<string>;
	let listenings: number;

	beforeEach(async () => {
		database = await createTestDatabase();
		listener = null;
		heard = [];
		listenings = 0;
	});

	afterEach(async () => {
		listener?.close();
		await database.drop();
	});

	function listen(): ChannelListener {
		const input = {
			pool: database.pool,
			channel: CHANNEL,
			onNotification: (payload: string) => heard.push(payload),
			failureLog: QUIET_FAILURE_LOG,
		};

		return listenToChannel({ ...input, onListening: () => (listenings += 1), relistenDelayMs: RELISTEN_DELAY_MS });
	}

	async function listeningBackends(): Promise<ReadonlyArray<number>> {
		const result = await database.pool.query<{ pid: number }>(
			`select pid from pg_stat_activity where datname = current_database() and query like 'listen %'`,
		);

		return result.rows.map((row) => row.pid);
	}

	async function waitForListeners(count: number): Promise<ReadonlyArray<number>> {
		return vi.waitFor(async () => {
			const backends = await listeningBackends();

			expect(backends).toHaveLength(count);

			return backends;
		}, WAIT);
	}

	async function notify(payload: string): Promise<void> {
		await database.pool.query('select pg_notify($1, $2)', [CHANNEL, payload]);
	}

	it('hears what is said on its channel', async () => {
		listener = listen();
		await waitForListeners(1);
		await notify('copy queued');

		await vi.waitFor(() => expect(heard).toEqual(['copy queued']), WAIT);
	});

	it('says when it listens, and again once it listens after a drop: what was said meanwhile went unheard', async () => {
		listener = listen();

		const [first] = await waitForListeners(1);

		await vi.waitFor(() => expect(listenings).toBe(1), WAIT);
		await database.pool.query('select pg_terminate_backend($1)', [first]);

		await vi.waitFor(() => expect(listenings).toBe(2), WAIT);
	});

	it('listens again on a new connection when the database drops it', async () => {
		listener = listen();

		const [first] = await waitForListeners(1);

		await database.pool.query('select pg_terminate_backend($1)', [first]);
		await vi.waitFor(async () => expect(await listeningBackends()).not.toContain(first), WAIT);
		await waitForListeners(1);
		await notify('after the drop');

		await vi.waitFor(() => expect(heard).toEqual(['after the drop']), WAIT);
	});

	it('gives its connection up once closed, and hears nothing more', async () => {
		listener = listen();
		await waitForListeners(1);
		listener.close();
		await waitForListeners(0);
		await notify('too late');

		expect(heard).toEqual([]);
	});
});
