import { afterEach, describe, expect, it } from 'vitest';

import { ServerBusyError } from '../../domain/errors';
import { createTestDatabase, type TestDatabase } from '../../test/testDatabase';
import { createPool, IDLE_IN_TRANSACTION_TIMEOUT_MS, isDatabaseReachable, STATEMENT_TIMEOUT_MS } from './database';

// Nothing listens on port 1, so the connection is refused at once.
const UNREACHABLE_DATABASE_URL = 'postgres://nobody:nothing@127.0.0.1:1/none';

describe('isDatabaseReachable', () => {
	let testDatabase: TestDatabase | undefined;

	afterEach(async () => {
		await testDatabase?.drop();
		testDatabase = undefined;
	});

	it('is true for a database that answers', async () => {
		testDatabase = await createTestDatabase();

		expect(await isDatabaseReachable(testDatabase.pool)).toBe(true);
	});

	it('is false, without throwing, for a database that does not', async () => {
		const pool = createPool(UNREACHABLE_DATABASE_URL);

		expect(await isDatabaseReachable(pool)).toBe(false);
		await pool.end();
	});
});

describe('createPool', () => {
	let testDatabase: TestDatabase | undefined;

	afterEach(async () => {
		await testDatabase?.drop();
		testDatabase = undefined;
	});

	// The server's limits, not only the driver's: only the server cancels a statement and frees its locks.
	it('opens every connection with the server cancelling slow statements and abandoned transactions', async () => {
		testDatabase = await createTestDatabase();

		const result = await testDatabase.pool.query<{ statement: string; idle: string }>(
			"select current_setting('statement_timeout') as statement, current_setting('idle_in_transaction_session_timeout') as idle",
		);

		expect(result.rows[0]).toEqual({
			statement: `${String(STATEMENT_TIMEOUT_MS / 1000)}s`,
			idle: `${String(IDLE_IN_TRANSACTION_TIMEOUT_MS / 1000)}s`,
		});
	});

	// A full pool must tell the client to come back, not look like a failure of the server.
	it('fails the wait for a connection, when none comes free in time, as the server being busy', async () => {
		testDatabase = await createTestDatabase();

		const { pool } = testDatabase;
		const held = await Promise.all(Array.from({ length: pool.options.max }, () => pool.connect()));

		try {
			await Promise.all([
				expect(pool.query('select 1')).rejects.toBeInstanceOf(ServerBusyError),
				expect(pool.connect()).rejects.toBeInstanceOf(ServerBusyError),
			]);
		} finally {
			held.forEach((client) => client.release());
		}
	});

	// The database restarting, or failing over, ends the idle connections: the process goes on.
	it('keeps working after the server ends its idle connections', async () => {
		testDatabase = await createTestDatabase();

		const { pool } = testDatabase;
		const idle = await pool.connect();
		const other = await pool.connect();
		const ended = new Promise<void>((resolve) => {
			idle.once('error', () => resolve());
		});
		const { rows } = await idle.query<{ pid: number }>('select pg_backend_pid() as pid');

		idle.release();
		await other.query('select pg_terminate_backend($1)', [rows[0]?.pid]);
		other.release();
		await ended;

		expect(await isDatabaseReachable(pool)).toBe(true);
	});
});
