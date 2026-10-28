import { PostgreSqlContainer } from '@testcontainers/postgresql';
import type { TestProject } from 'vitest/node';

import { MIGRATIONS_FOLDER, runMigrations } from '../infrastructure/database/database';
import { TEMPLATE_DATABASE } from './testConstants';

declare module 'vitest' {
	export interface ProvidedContext {
		postgresAdminUrl: string;
	}
}

// The same image as compose.yaml, so the tests run against the Postgres of development.
const POSTGRES_IMAGE = 'postgres:18.6@sha256:979bccfde35445db618c65107d27d08c6c21339d8dc3ad4c830c6633947be0e4';

/**
 * Starts Postgres once and migrates a template database that every test file clones.
 */
export default async function setup(project: TestProject): Promise<() => Promise<void>> {
	const container = await new PostgreSqlContainer(POSTGRES_IMAGE).withDatabase(TEMPLATE_DATABASE).start();
	const adminUrl = new URL(container.getConnectionUri());

	await runMigrations(adminUrl.href, MIGRATIONS_FOLDER);
	adminUrl.pathname = '/postgres';
	project.provide('postgresAdminUrl', adminUrl.href);

	return async function teardown(): Promise<void> {
		await container.stop();
	};
}
