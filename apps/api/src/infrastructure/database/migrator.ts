import { setTimeout as sleep } from 'node:timers/promises';
import { readMigrationFiles, type MigrationMeta } from 'drizzle-orm/migrator';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';

import { isLockNotAvailable } from './postgresErrors';

// Relative to the working directory: apps/api in development, /app in the container image.
export const MIGRATIONS_FOLDER = 'drizzle';

// A migration waiting for a table's lock queues every query on that table behind it: past this it
// gives up instead, and the run is tried again.
export const MIGRATION_LOCK_TIMEOUT_MS = 3000;
export const MIGRATION_ATTEMPTS = 3;
const MIGRATION_RETRY_DELAY_MS = 1000;

type AppliedMigration = { readonly hash: string; readonly created_at: string };
type AppliedMigrations = ReadonlyArray<AppliedMigration>;
type MigrationFiles = ReadonlyArray<MigrationMeta>;

/**
 * A migration already applied whose file changed or went away. Drizzle only applies files newer
 * than the last one applied, so an edited one would be skipped without a word and the schema would
 * drift from the files.
 */
export class AppliedMigrationChangedError extends Error {
	override readonly name = 'AppliedMigrationChangedError';
}

/**
 * A migration not applied yet whose time comes before the last one applied, as when two branches each add one and
 * the older one merges last. Drizzle only applies files newer than the last one applied, so it would never run it.
 */
export class SkippedMigrationError extends Error {
	override readonly name = 'SkippedMigrationError';
}

/**
 * On a pool of its own without the request limits (a migration may take as long as it needs), but never waiting long
 * for a lock.
 */
export async function runMigrations(connectionString: string, migrationsFolder: string): Promise<void> {
	const pool = new pg.Pool({
		connectionString,
		max: 1,
		options: `-c lock_timeout=${String(MIGRATION_LOCK_TIMEOUT_MS)}`,
	});

	try {
		const migrations = readMigrationFiles({ migrationsFolder });
		const applied = await readAppliedMigrations(pool);

		refuseChangedMigrations(applied, migrations);
		refuseSkippedMigrations(applied, migrations);
		await migrateRetryingLocks(pool, migrationsFolder);
	} finally {
		await pool.end();
	}
}

// None on a database that never ran a migration.
async function readAppliedMigrations(pool: pg.Pool): Promise<AppliedMigrations> {
	const exists = await pool.query<{ table: string | null }>(
		`select to_regclass('drizzle.__drizzle_migrations') as "table"`,
	);

	if (exists.rows[0]?.table === null) {
		return [];
	}

	const applied = await pool.query<AppliedMigration>('select hash, created_at from drizzle.__drizzle_migrations');

	return applied.rows;
}

function refuseChangedMigrations(applied: AppliedMigrations, files: MigrationFiles): void {
	const hashByTime = new Map(files.map((file) => [file.folderMillis, file.hash]));

	for (const row of applied) {
		const fileHash = hashByTime.get(Number(row.created_at));

		if (fileHash === undefined) {
			throw new AppliedMigrationChangedError(`The migration applied at ${row.created_at} has no file any more`);
		}

		if (fileHash !== row.hash) {
			throw new AppliedMigrationChangedError(
				`The migration applied at ${row.created_at} was edited after it ran: add a new migration instead, or reset the local database`,
			);
		}
	}
}

function refuseSkippedMigrations(applied: AppliedMigrations, files: MigrationFiles): void {
	const appliedTimes = new Set(applied.map((row) => Number(row.created_at)));
	const lastAppliedTime = Math.max(...appliedTimes);

	for (const file of files) {
		const isApplied = appliedTimes.has(file.folderMillis);
		const isBeforeLastApplied = file.folderMillis < lastAppliedTime;
		const isSkippedByDrizzle = !isApplied && isBeforeLastApplied;

		if (!isSkippedByDrizzle) {
			continue;
		}

		throw new SkippedMigrationError(
			`The migration of ${String(file.folderMillis)} comes before the last one applied and would never run: generate it again so it comes after`,
		);
	}
}

async function migrateRetryingLocks(pool: pg.Pool, migrationsFolder: string): Promise<void> {
	for (let attempt = 1; ; attempt += 1) {
		try {
			await migrate(drizzle(pool), { migrationsFolder });

			return;
		} catch (error) {
			const isLastAttempt = attempt >= MIGRATION_ATTEMPTS;

			// The run is one transaction: a lock that timed out rolled all of it back.
			if (isLastAttempt || !isLockNotAvailable(error)) {
				throw error;
			}

			await sleep(MIGRATION_RETRY_DELAY_MS);
		}
	}
}
