import { Writable } from 'node:stream';
import type { FastifyInstance, LightMyRequestResponse } from 'fastify';

import { API_PATHS } from '@archeion/shared';

import type { AssistantModel } from '../application/ai/assistantModel';
import type { DownloadUrlSigner } from '../application/files/downloadUrlSigner';
import type { FailureLog } from '../application/shared/failureLog';
import { hashToken } from '../application/shared/secureTokens';
import { buildAppServices } from '../composition';
import { buildEventDeliveries } from '../composition/eventDeliveries';
import { buildRepositories } from '../composition/repositories';
import { buildWorkerTasks, type WorkerTasks } from '../composition/workerTasks';
import { loadConfig } from '../config';
import { STATUS } from '../constants/archeion';
import { unavailableAssistantModel } from '../infrastructure/ai/unavailableAssistantModel';
import { createDatabase } from '../infrastructure/database/database';
import { createLocalAccounts } from '../infrastructure/database/drizzleLocalAccounts';
import { createLogProductEvents } from '../infrastructure/observability/logProductEvents';
import { createArgon2PasswordHasher, type Argon2Cost } from '../infrastructure/security/argon2PasswordHasher';
import { buildApp } from '../interfaces/http/app';
import type { AppServices } from '../interfaces/http/appServices';
import { SESSION_COOKIE } from '../interfaces/http/cookies';
import { createRecordingAccountMailer, type RecordingAccountMailer } from './recordingAccountMailer';
import { TEST_BUCKET, TEST_ORIGIN } from './testConstants';
import { createTestDatabase, type TestDatabase } from './testDatabase';
import { createTestStorage, type TestStorage } from './testStorage';

export type TestApp = {
	readonly app: FastifyInstance;
	readonly database: TestDatabase;
	readonly mailer: RecordingAccountMailer;
	readonly storage: TestStorage;
	// Hands the events waiting to their consumers, as the worker would: the emails, the product events.
	readonly deliverEvents: () => Promise<void>;
	// The worker's tasks on this app's database, storage and mailer; another signer for the indexer
	// that must fail to reach the files.
	readonly workerTasks: (contentSigner?: DownloadUrlSigner) => WorkerTasks;
	// The JSON log lines the app wrote so far, parsed.
	readonly readLogs: () => ReadonlyArray<Record<string, unknown>>;
	// Signs a person in with `TEST_PASSWORD` through the real route, the account made confirmed first
	// if it is not there, and returns their `cookie` header. They typed the password just now, unless
	// `typedAt` says when (or null: never, as in the demonstration).
	readonly signIn: (email: string, typedAt?: Date | null) => Promise<string>;
	readonly close: () => Promise<void>;
};

export const TEST_VERSION = 'test-version';

// The failures a test does not look at: a history line the worker could not write, say.
export const QUIET_FAILURE_LOG: FailureLog = { warn: () => undefined };
// Every request that changes state must come from the app (interfaces/http/sameOrigin.ts).
export const SAME_ORIGIN = { origin: TEST_ORIGIN } as const;

// As CloudFront would send it; a request without it is counted by the connection's address.
export const TEST_ORIGIN_SECRET = 'test-origin-secret-of-at-least-32-characters';

// The password of every account `signIn` makes.
export const TEST_PASSWORD = 'a test password of the suite';

// Argon2id at its lowest sensible cost: the hash and its checks are the same code, without the
// memory and the time that make guessing expensive, which a test run would pay on every sign-in.
const TEST_ARGON2_COST: Argon2Cost = { memoryCost: 1024, timeCost: 1 };

const TEST_ENV = {
	NODE_ENV: 'test',
	APP_VERSION: TEST_VERSION,
	APP_ORIGIN: TEST_ORIGIN,
	DATABASE_URL: 'postgres://unused@localhost/unused',
	S3_BUCKET: TEST_BUCKET,
	ORIGIN_SECRET: TEST_ORIGIN_SECRET,
	EVENTS_SALT_SECRET: 'test-events-secret-of-at-least-32-characters',
};

/**
 * The real app on its own database and the storage of the run, with the emails and the logs in
 * memory.
 * `overrides` replaces single services, for the failures a real database cannot be made to show;
 * `assistantModel` stands in for the model provider, which the tests never call; `environment` adds
 * to the variables of the test run, for a setting that is off by default.
 */
export async function buildTestApp(
	overrides: Partial<AppServices> = {},
	assistantModel: AssistantModel = unavailableAssistantModel,
	environment: Readonly<Record<string, string>> = {},
): Promise<TestApp> {
	const logLines: string[] = [];
	const logStream = new Writable({ write: captureLogLine });
	const config = loadConfig({ ...TEST_ENV, ...environment });
	const database = await createTestDatabase();
	const mailer = createRecordingAccountMailer(deliverEvents);
	const passwords = createArgon2PasswordHasher(TEST_ARGON2_COST);
	const localAccounts = createLocalAccounts(createDatabase(database.pool));
	const testPasswordHash = passwords.hash(TEST_PASSWORD);
	const storage = createTestStorage();
	// Into the same lines as the requests', as in production.
	const eventLogger = {
		info: (fields: object, msg: string) => logLines.push(JSON.stringify({ ...fields, msg })),
		warn: (fields: object, msg: string) => logLines.push(JSON.stringify({ ...fields, msg })),
	};
	const productEvents = createLogProductEvents({ logger: eventLogger, saltSecret: config.eventsSaltSecret });
	const services = {
		...buildAppServices({
			pool: database.pool,
			passwords,
			storage: storage.storage,
			signer: storage.signer,
			assistantModel,
			productEvents,
			failureLog: eventLogger,
			fileTypes: config.fileTypes,
		}),
		...overrides,
	};
	const app = await buildApp({ config, services, logStream });
	const runDeliveries = buildEventDeliveries(buildRepositories(createDatabase(database.pool)), {
		mailer,
		productEvents,
		failureLog: eventLogger,
	});

	function captureLogLine(chunk: Buffer, _encoding: BufferEncoding, callback: () => void): void {
		logLines.push(chunk.toString());
		callback();
	}

	function readLogs(): ReadonlyArray<Record<string, unknown>> {
		return logLines.map(parseLogLine);
	}

	async function signIn(email: string, typedAt?: Date | null): Promise<string> {
		await localAccounts.ensure(email, await testPasswordHash);

		const payload = { email, password: TEST_PASSWORD };
		const response = await app.inject({ method: 'POST', url: API_PATHS.signIn, headers: SAME_ORIGIN, payload });
		const sessionToken = readCookie(response, SESSION_COOKIE);

		if (typedAt !== undefined) {
			await database.pool.query('update sessions set authenticated_at = $1 where token_hash = $2', [
				typedAt,
				hashToken(sessionToken),
			]);
		}

		return `${SESSION_COOKIE}=${sessionToken}`;
	}

	// Until none is due: one that fails waits for a later try, past the end of the test.
	async function deliverEvents(): Promise<void> {
		let run = await runDeliveries();

		while (run.status !== STATUS.idle) {
			run = await runDeliveries();
		}
	}

	function workerTasks(contentSigner: DownloadUrlSigner = storage.signer): WorkerTasks {
		const dependencies = {
			pool: database.pool,
			storage: storage.storage,
			contentSigner,
			failureLog: QUIET_FAILURE_LOG,
			mailer,
			productEvents,
		};

		return buildWorkerTasks(dependencies);
	}

	async function close(): Promise<void> {
		await app.close();
		await database.drop();
	}

	return { app, database, mailer, storage, deliverEvents, workerTasks, readLogs, signIn, close };
}

/**
 * The value a response set for a cookie; fails the test when the response did not set it.
 */
export function readCookie(response: LightMyRequestResponse, name: string): string {
	const cookie = response.cookies.find((candidate) => candidate.name === name);

	if (cookie === undefined) {
		throw new Error(`The response did not set the ${name} cookie`);
	}

	return cookie.value;
}

function parseLogLine(line: string): Record<string, unknown> {
	const parsed: unknown = JSON.parse(line);

	if (typeof parsed !== 'object' || parsed === null) {
		throw new Error(`Log line is not a JSON object: ${line}`);
	}

	return Object.fromEntries(Object.entries(parsed));
}
