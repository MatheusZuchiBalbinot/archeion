import { S3Client } from '@aws-sdk/client-s3';
import { PostgreSqlContainer } from '@testcontainers/postgresql';
import { GenericContainer, Wait } from 'testcontainers';
import type { TestProject } from 'vitest/node';

import { MIGRATIONS_FOLDER, runMigrations } from '../infrastructure/database/migrator';
import { prepareBucket } from '../infrastructure/storage/prepareBucket';
import { TEMPLATE_DATABASE, TEST_BUCKET, TEST_ORIGIN, TEST_STORAGE_CREDENTIALS } from './testConstants';

declare module 'vitest' {
	export interface ProvidedContext {
		postgresAdminUrl: string;
		storageEndpoint: string;
	}
}

// The same images as compose.yaml, so the tests run against the services of development.
const POSTGRES_IMAGE = 'postgres:18.6@sha256:979bccfde35445db618c65107d27d08c6c21339d8dc3ad4c830c6633947be0e4';
const STORAGE_IMAGE = 'rustfs/rustfs:1.0.4@sha256:ed9210d6411d77ffceb70d94b964a3cb7d225983368bc25bebe01e995293dcc2';
const STORAGE_PORT = 9000;

/**
 * Starts Postgres and the storage once for the run. Migrates a template database that every test
 * file clones, and creates the bucket the way production has it.
 */
export default async function setup(project: TestProject): Promise<() => Promise<void>> {
	const storageContainer = new GenericContainer(STORAGE_IMAGE)
		.withEnvironment({
			RUSTFS_ACCESS_KEY: TEST_STORAGE_CREDENTIALS.accessKeyId,
			RUSTFS_SECRET_KEY: TEST_STORAGE_CREDENTIALS.secretAccessKey,
		})
		.withExposedPorts(STORAGE_PORT)
		.withWaitStrategy(Wait.forHttp('/health', STORAGE_PORT));
	const [postgres, storage] = await Promise.all([
		new PostgreSqlContainer(POSTGRES_IMAGE).withDatabase(TEMPLATE_DATABASE).start(),
		storageContainer.start(),
	]);
	const adminUrl = new URL(postgres.getConnectionUri());
	const storageEndpoint = `http://${storage.getHost()}:${storage.getMappedPort(STORAGE_PORT)}`;
	const storageClient = new S3Client({
		endpoint: storageEndpoint,
		region: 'us-east-1',
		forcePathStyle: true,
		credentials: TEST_STORAGE_CREDENTIALS,
	});

	await runMigrations(adminUrl.href, MIGRATIONS_FOLDER);
	await prepareBucket(storageClient, { bucket: TEST_BUCKET, allowedOrigin: TEST_ORIGIN });
	adminUrl.pathname = '/postgres';
	project.provide('postgresAdminUrl', adminUrl.href);
	project.provide('storageEndpoint', storageEndpoint);

	return async function teardown(): Promise<void> {
		await Promise.all([postgres.stop(), storage.stop()]);
	};
}
