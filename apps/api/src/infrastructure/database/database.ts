import { drizzle, type NodePgQueryResultHKT } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import type { PgDatabase } from 'drizzle-orm/pg-core';
import pg from 'pg';

import * as schema from './schema';

// The pool's database or a transaction of it: a repository built on a transaction joins it.
export type Database = PgDatabase<NodePgQueryResultHKT, typeof schema>;

// What a query needs to run, inside a transaction or not.
export type Executor = Pick<Database, 'select' | 'insert' | 'update' | 'delete' | 'execute'>;

// Relative to the working directory: apps/api in development, /app in the container image.
export const MIGRATIONS_FOLDER = 'drizzle';

const MAX_POOL_CONNECTIONS = 10;
// A database that does not answer fails the request instead of holding it open.
const CONNECTION_TIMEOUT_MS = 5000;

// Enforced by the server, which cancels the statement and lets go of its locks: a statement stuck
// under the owner's lock would otherwise hold every write of that owner after the request gave up.
export const STATEMENT_TIMEOUT_MS = 10_000;
// A transaction left open between statements (a request that died halfway) is ended, locks included.
export const IDLE_IN_TRANSACTION_TIMEOUT_MS = 15_000;
// Only a net for a connection that stops answering: past the server's own limit, so the server's
// cancel is what normally ends a slow statement.
const QUERY_TIMEOUT_MS = STATEMENT_TIMEOUT_MS + 2000;
const SESSION_OPTIONS = `-c statement_timeout=${String(STATEMENT_TIMEOUT_MS)} -c idle_in_transaction_session_timeout=${String(IDLE_IN_TRANSACTION_TIMEOUT_MS)}`;

/**
 * One pool for the whole process, closed on shutdown.
 */
export function createPool(connectionString: string): pg.Pool {
	return new pg.Pool({
		connectionString,
		max: MAX_POOL_CONNECTIONS,
		connectionTimeoutMillis: CONNECTION_TIMEOUT_MS,
		query_timeout: QUERY_TIMEOUT_MS,
		options: SESSION_OPTIONS,
	});
}

export function createDatabase(pool: pg.Pool): Database {
	return drizzle(pool, { schema });
}

/**
 * Whether the database answers a trivial query in time. Never throws: a failure means "down".
 */
export async function isDatabaseReachable(pool: pg.Pool): Promise<boolean> {
	try {
		await pool.query('select 1');

		return true;
	} catch {
		// The health endpoint reports the outage as `degraded`; the cause shows in the database's own logs.
		return false;
	}
}

// Its own pool, without the request limits: a migration may take as long as it needs.
export async function runMigrations(connectionString: string, migrationsFolder: string): Promise<void> {
	const pool = new pg.Pool({ connectionString, max: 1 });

	try {
		await migrate(drizzle(pool), { migrationsFolder });
	} finally {
		await pool.end();
	}
}
