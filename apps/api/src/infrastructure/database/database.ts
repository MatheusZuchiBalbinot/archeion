import { drizzle, type NodePgQueryResultHKT } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import type { PgDatabase } from 'drizzle-orm/pg-core';
import pg from 'pg';

import { ServerBusyError } from '../../domain/errors';
import * as schema from './schema';

// The pool's database or a transaction of it: a repository built on a transaction joins it.
export type Database = PgDatabase<NodePgQueryResultHKT, typeof schema>;

// What a query needs to run, inside a transaction or not.
export type Executor = Pick<Database, 'select' | 'insert' | 'update' | 'delete' | 'execute'>;

type ConnectCallback = Parameters<pg.Pool['connect']>[0];

// Relative to the working directory: apps/api in development, /app in the container image.
export const MIGRATIONS_FOLDER = 'drizzle';

// Room for a drive-wide read and the notifications, which each ask their queries at once, beside
// the plain reads. Two processes (API and worker) stay far below Postgres's 100 connections.
export const MAX_POOL_CONNECTIONS = 15;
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
// pg's pool tells that no connection came free in time only by this message.
const POOL_TIMEOUT_MESSAGE = 'timeout exceeded when trying to connect';
const SESSION_OPTIONS = `-c statement_timeout=${String(STATEMENT_TIMEOUT_MS)} -c idle_in_transaction_session_timeout=${String(IDLE_IN_TRANSACTION_TIMEOUT_MS)}`;

// A pool whose wait for a free connection, when it runs out, fails as the server being busy: the
// client is told to come back in a moment instead of seeing an internal error. Drizzle and `query`
// both get their connection through `connect`.
class BusyAwarePool extends pg.Pool {
	override connect(): Promise<pg.PoolClient>;
	override connect(callback: ConnectCallback): void;
	override connect(callback?: ConnectCallback): Promise<pg.PoolClient> | undefined {
		if (callback === undefined) {
			return super.connect().catch((error: unknown) => {
				throw error instanceof Error ? asBusyWhenPoolFull(error) : error;
			});
		}

		super.connect((error, client, done) => {
			callback(error === undefined ? undefined : asBusyWhenPoolFull(error), client, done);
		});

		return undefined;
	}
}

/**
 * One pool for the whole process, closed on shutdown.
 */
export function createPool(connectionString: string): pg.Pool {
	const pool = new BusyAwarePool({
		connectionString,
		max: MAX_POOL_CONNECTIONS,
		connectionTimeoutMillis: CONNECTION_TIMEOUT_MS,
		query_timeout: QUERY_TIMEOUT_MS,
		options: SESSION_OPTIONS,
	});

	// An idle connection the server ended (a restart, a failover) is already out of the pool, and the
	// next query opens a new one. Without a listener, Node treats the event as fatal and the process
	// dies with every request in flight.
	pool.on('error', () => undefined);

	return pool;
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

function asBusyWhenPoolFull(error: Error): Error {
	if (error.message !== POOL_TIMEOUT_MESSAGE) {
		return error;
	}

	return new ServerBusyError('No database connection came free in time', { cause: error });
}
