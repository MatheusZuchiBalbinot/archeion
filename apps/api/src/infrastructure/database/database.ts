import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';

import * as schema from './schema';

export type Database = NodePgDatabase<typeof schema>;

// Relative to the working directory: apps/api in development, /app in the container image.
export const MIGRATIONS_FOLDER = 'drizzle';

const MAX_POOL_CONNECTIONS = 10;
// A database that does not answer fails the request instead of holding it open.
const CONNECTION_TIMEOUT_MS = 5000;
const QUERY_TIMEOUT_MS = 10_000;

/**
 * One pool for the whole process, closed on shutdown.
 */
export function createPool(connectionString: string): pg.Pool {
	return new pg.Pool({
		connectionString,
		max: MAX_POOL_CONNECTIONS,
		connectionTimeoutMillis: CONNECTION_TIMEOUT_MS,
		query_timeout: QUERY_TIMEOUT_MS,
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

export async function runMigrations(connectionString: string, migrationsFolder: string): Promise<void> {
	const pool = new pg.Pool({ connectionString, max: 1 });

	try {
		await migrate(drizzle(pool), { migrationsFolder });
	} finally {
		await pool.end();
	}
}
