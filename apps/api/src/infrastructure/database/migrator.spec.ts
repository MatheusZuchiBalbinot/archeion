import { randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import pg from 'pg';
import { afterEach, beforeEach, describe, expect, inject, it } from 'vitest';

import {
	AppliedMigrationChangedError,
	MIGRATION_ATTEMPTS,
	MIGRATION_LOCK_TIMEOUT_MS,
	runMigrations,
	SkippedMigrationError,
} from './migrator';
import { isLockNotAvailable } from './postgresErrors';

type Migration = { readonly tag: string; readonly when: number; readonly sql: string };

const CREATE_NOTES: Migration = {
	tag: '0000_create_notes_table',
	when: 1_700_000_000_000,
	sql: 'create table notes (id int primary key);',
};
const ADD_TITLE: Migration = {
	tag: '0001_add_title_to_notes_table',
	when: 1_700_000_001_000,
	sql: 'alter table notes add column title text;',
};
const ADD_BODY: Migration = {
	tag: '0002_add_body_to_notes_table',
	when: 1_700_000_002_000,
	sql: 'alter table notes add column body text;',
};
// Every attempt waits the whole lock timeout, with a pause between them.
const ALL_ATTEMPTS_TIMEOUT_MS = 30_000;
// Held past the first attempt's wait, and let go before the last one ends.
const LOCK_HELD_MS = MIGRATION_LOCK_TIMEOUT_MS + 500;

describe('runMigrations', () => {
	let adminUrl: string;
	let databaseName: string;
	let databaseUrl: string;
	let migrationsFolder: string;

	beforeEach(async () => {
		adminUrl = inject('postgresAdminUrl');
		// Generated here, never from input: safe to put in the statement as an identifier.
		databaseName = `migrator_${randomUUID().replaceAll('-', '')}`;
		await runStatement(adminUrl, `create database "${databaseName}"`);

		const url = new URL(adminUrl);

		url.pathname = `/${databaseName}`;
		databaseUrl = url.href;
		migrationsFolder = await mkdtemp(path.join(tmpdir(), 'archeion-migrations-'));
	});

	afterEach(async () => {
		await runStatement(adminUrl, `drop database "${databaseName}" with (force)`);
		await rm(migrationsFolder, { recursive: true, force: true });
	});

	async function writeMigrations(migrations: ReadonlyArray<Migration>): Promise<void> {
		const entries = migrations.map((migration, index) => ({
			idx: index,
			version: '7',
			when: migration.when,
			tag: migration.tag,
			breakpoints: true,
		}));

		await mkdir(path.join(migrationsFolder, 'meta'), { recursive: true });
		await writeFile(
			path.join(migrationsFolder, 'meta', '_journal.json'),
			JSON.stringify({ version: '7', dialect: 'postgresql', entries }),
		);
		await Promise.all(
			migrations.map((migration) => writeFile(path.join(migrationsFolder, `${migration.tag}.sql`), migration.sql)),
		);
	}

	async function columnsOfNotes(): Promise<ReadonlyArray<string>> {
		const client = new pg.Client({ connectionString: databaseUrl });

		await client.connect();

		try {
			const result = await client.query<{ column_name: string }>(
				"select column_name from information_schema.columns where table_name = 'notes' order by column_name",
			);

			return result.rows.map((row) => row.column_name);
		} finally {
			await client.end();
		}
	}

	// A long read on `notes`, holding the lock an `alter table` waits for, until `release` is called.
	async function holdNotes(): Promise<{ release: () => Promise<void> }> {
		const client = new pg.Client({ connectionString: databaseUrl });

		await client.connect();
		await client.query('begin');
		await client.query('select * from notes');

		async function release(): Promise<void> {
			await client.query('rollback');
			await client.end();
		}

		return { release };
	}

	it('applies the pending migrations once', async () => {
		await writeMigrations([CREATE_NOTES]);
		await runMigrations(databaseUrl, migrationsFolder);
		await writeMigrations([CREATE_NOTES, ADD_TITLE]);
		await runMigrations(databaseUrl, migrationsFolder);
		await runMigrations(databaseUrl, migrationsFolder);

		expect(await columnsOfNotes()).toEqual(['id', 'title']);
	});

	it('refuses a migration edited after it ran, instead of skipping it', async () => {
		await writeMigrations([CREATE_NOTES]);
		await runMigrations(databaseUrl, migrationsFolder);
		await writeMigrations([{ ...CREATE_NOTES, sql: 'create table notes (id int primary key, body text);' }, ADD_TITLE]);

		await expect(runMigrations(databaseUrl, migrationsFolder)).rejects.toThrow(AppliedMigrationChangedError);
		expect(await columnsOfNotes()).toEqual(['id']);
	});

	it('refuses to run when a migration that ran has no file any more', async () => {
		await writeMigrations([CREATE_NOTES, ADD_TITLE]);
		await runMigrations(databaseUrl, migrationsFolder);
		await rm(migrationsFolder, { recursive: true });
		await writeMigrations([CREATE_NOTES]);

		await expect(runMigrations(databaseUrl, migrationsFolder)).rejects.toThrow(AppliedMigrationChangedError);
	});

	it('refuses a migration older than the last one applied, instead of never running it', async () => {
		await writeMigrations([CREATE_NOTES, ADD_BODY]);
		await runMigrations(databaseUrl, migrationsFolder);
		await writeMigrations([CREATE_NOTES, ADD_TITLE, ADD_BODY]);

		await expect(runMigrations(databaseUrl, migrationsFolder)).rejects.toThrow(SkippedMigrationError);
		expect(await columnsOfNotes()).toEqual(['body', 'id']);
	});

	it(
		'gives up on a lock held too long instead of queueing every query behind it',
		{ timeout: ALL_ATTEMPTS_TIMEOUT_MS },
		async () => {
			await writeMigrations([CREATE_NOTES]);
			await runMigrations(databaseUrl, migrationsFolder);
			await writeMigrations([CREATE_NOTES, ADD_TITLE]);

			const lock = await holdNotes();
			const startedAt = Date.now();

			try {
				const failure: unknown = await runMigrations(databaseUrl, migrationsFolder).catch((error: unknown) => error);

				expect(isLockNotAvailable(failure)).toBe(true);
				expect(Date.now() - startedAt).toBeGreaterThanOrEqual(MIGRATION_ATTEMPTS * MIGRATION_LOCK_TIMEOUT_MS);
			} finally {
				await lock.release();
			}

			expect(await columnsOfNotes()).toEqual(['id']);
		},
	);

	it('tries again when the lock comes free', { timeout: ALL_ATTEMPTS_TIMEOUT_MS }, async () => {
		await writeMigrations([CREATE_NOTES]);
		await runMigrations(databaseUrl, migrationsFolder);
		await writeMigrations([CREATE_NOTES, ADD_TITLE]);

		const lock = await holdNotes();
		const releasing = sleep(LOCK_HELD_MS).then(lock.release);

		await runMigrations(databaseUrl, migrationsFolder);
		await releasing;

		expect(await columnsOfNotes()).toEqual(['id', 'title']);
	});
});

async function runStatement(connectionString: string, statement: string): Promise<void> {
	const client = new pg.Client({ connectionString });

	await client.connect();

	try {
		await client.query(statement);
	} finally {
		await client.end();
	}
}
