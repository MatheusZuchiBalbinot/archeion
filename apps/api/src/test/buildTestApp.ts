import { Writable } from 'node:stream';
import type { FastifyInstance, LightMyRequestResponse } from 'fastify';

import { API_PATHS } from '@archeion/shared';

import type { AssistantModel } from '../application/ai/assistantModel';
import type { FailureLog } from '../application/shared/failureLog';
import { buildAppServices } from '../composition';
import { loadConfig } from '../config';
import { unavailableAssistantModel } from '../infrastructure/ai/unavailableAssistantModel';
import { createLogProductEvents } from '../infrastructure/observability/logProductEvents';
import { buildApp } from '../interfaces/http/app';
import type { AppServices } from '../interfaces/http/appServices';
import { SESSION_COOKIE, SIGN_IN_COOKIE } from '../interfaces/http/cookies';
import { createFakeIdentityProvider, type FakeIdentityProvider } from './fakeIdentityProvider';
import { TEST_BUCKET, TEST_ORIGIN } from './testConstants';
import { createTestDatabase, type TestDatabase } from './testDatabase';
import { createTestStorage, type TestStorage } from './testStorage';

export type TestApp = {
	readonly app: FastifyInstance;
	readonly database: TestDatabase;
	readonly identityProvider: FakeIdentityProvider;
	readonly storage: TestStorage;
	// The JSON log lines the app wrote so far, parsed.
	readonly readLogs: () => ReadonlyArray<Record<string, unknown>>;
	// Signs a person in through the real routes and returns their `cookie` header. They typed their
	// password just now, unless `typedAt` says when (or null: the provider does not say).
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

const TEST_ENV = {
	NODE_ENV: 'test',
	APP_VERSION: TEST_VERSION,
	APP_ORIGIN: TEST_ORIGIN,
	DATABASE_URL: 'postgres://unused@localhost/unused',
	OIDC_ISSUER_URL: 'https://idp.test',
	OIDC_CLIENT_ID: 'archeion-test',
	OIDC_CLIENT_SECRET: 'test-secret',
	S3_BUCKET: TEST_BUCKET,
	ORIGIN_SECRET: TEST_ORIGIN_SECRET,
	EVENTS_SALT_SECRET: 'test-events-secret-of-at-least-32-characters',
};

/**
 * The real app on its own database and the storage of the run, with the fake identity provider
 * and the logs in memory.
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
	const identityProvider = createFakeIdentityProvider();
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
			identityProvider,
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

	function captureLogLine(chunk: Buffer, _encoding: BufferEncoding, callback: () => void): void {
		logLines.push(chunk.toString());
		callback();
	}

	function readLogs(): ReadonlyArray<Record<string, unknown>> {
		return logLines.map(parseLogLine);
	}

	async function signIn(email: string, typedAt: Date | null = new Date()): Promise<string> {
		const start = await app.inject({ method: 'GET', url: API_PATHS.signIn });
		const state = new URL(start.headers.location ?? '').searchParams.get('state') ?? '';
		const code = identityProvider.issueCode({ subject: `subject-of-${email}`, email, authenticatedAt: typedAt });
		const signInCookie = `${SIGN_IN_COOKIE}=${readCookie(start, SIGN_IN_COOKIE)}`;
		const query = { code, state };
		const callback = await app.inject({ method: 'GET', url: API_PATHS.signInCallback, query, headers: { cookie: signInCookie } });

		return `${SESSION_COOKIE}=${readCookie(callback, SESSION_COOKIE)}`;
	}

	async function close(): Promise<void> {
		await app.close();
		await database.drop();
	}

	return { app, database, identityProvider, storage, readLogs, signIn, close };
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
