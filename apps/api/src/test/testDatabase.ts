import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { inject } from 'vitest';

import { createPool } from '../infrastructure/database/database';
import { TEMPLATE_DATABASE } from './testConstants';

export type TestDatabase = {
	readonly pool: pg.Pool;
	// For a test that needs a connection set up its own way (another time zone, say).
	readonly url: string;
	readonly drop: () => Promise<void>;
};

/**
 * A fresh, migrated database for one test file, so files can run in parallel without sharing rows.
 */
export async function createTestDatabase(): Promise<TestDatabase> {
	const adminUrl = inject('postgresAdminUrl');
	// Generated here, never from input: safe to put in the statement as an identifier.
	const databaseName = `test_${randomUUID().replaceAll('-', '')}`;
	const databaseUrl = new URL(adminUrl);

	await runAdminStatement(adminUrl, `create database "${databaseName}" template "${TEMPLATE_DATABASE}"`);
	databaseUrl.pathname = `/${databaseName}`;

	const pool = createPool(databaseUrl.href);

	async function drop(): Promise<void> {
		await pool.end();
		await runAdminStatement(adminUrl, `drop database "${databaseName}"`);
	}

	return { pool, url: databaseUrl.href, drop };
}

async function runAdminStatement(adminUrl: string, statement: string): Promise<void> {
	const client = new pg.Client({ connectionString: adminUrl });

	await client.connect();

	try {
		await client.query(statement);
	} finally {
		await client.end();
	}
}
