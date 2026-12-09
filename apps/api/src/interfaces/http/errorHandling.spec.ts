import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { errorResponseSchema } from '@archeion/shared';

import * as domainErrors from '../../domain/errors';
import { buildTestApp, SAME_ORIGIN, type TestApp } from '../../test/buildTestApp';

const ECHO_PATH = '/test/echo';
const FAILURE_PATH = '/test/failure';
const DOMAIN_ERROR_PATH = '/test/domain-error/:name';
const WRAPPED_BUSY_PATH = '/test/wrapped-busy';
const INTERNAL_DETAIL = 'connection to 10.0.0.5 refused';
const PINO_ERROR_LEVEL = 50;
// Over the 64 KiB body limit.
const OVERSIZED_BODY = JSON.stringify({ name: 'x'.repeat(70 * 1024) });
const JSON_HEADERS = { ...SAME_ORIGIN, 'content-type': 'application/json' };

describe('error handling', () => {
	let testApp: TestApp;

	beforeEach(async () => {
		testApp = await buildTestApp();
		registerTestRoutes(testApp.app);
	});

	afterEach(async () => {
		await testApp.close();
	});

	it('answers an unknown route with not_found', async () => {
		const response = await testApp.app.inject({ method: 'GET', url: '/api/nothing-here' });

		expect(response.statusCode).toBe(404);
		expect(readErrorCode(response.json())).toBe('not_found');
	});

	it('answers a body that fails its schema with validation_failed', async () => {
		const response = await testApp.app.inject({
			method: 'POST',
			url: ECHO_PATH,
			headers: SAME_ORIGIN,
			payload: { name: '' },
		});

		expect(response.statusCode).toBe(400);
		expect(readErrorCode(response.json())).toBe('validation_failed');
	});

	it('answers malformed JSON with bad_request', async () => {
		const response = await testApp.app.inject({
			method: 'POST',
			url: ECHO_PATH,
			headers: JSON_HEADERS,
			payload: '{"name":',
		});

		expect(response.statusCode).toBe(400);
		expect(readErrorCode(response.json())).toBe('bad_request');
	});

	it('answers a body over the limit with payload_too_large', async () => {
		const response = await testApp.app.inject({
			method: 'POST',
			url: ECHO_PATH,
			headers: JSON_HEADERS,
			payload: OVERSIZED_BODY,
		});

		expect(response.statusCode).toBe(413);
		expect(readErrorCode(response.json())).toBe('payload_too_large');
	});

	it('answers an unsupported content type with unsupported_media_type', async () => {
		const headers = { ...SAME_ORIGIN, 'content-type': 'application/xml' };
		const response = await testApp.app.inject({ method: 'POST', url: ECHO_PATH, headers, payload: '<name>a</name>' });

		expect(response.statusCode).toBe(415);
		expect(readErrorCode(response.json())).toBe('unsupported_media_type');
	});

	// A domain error left out of the table would reach the client as internal_error.
	it.each(Object.keys(domainErrors))('gives %s its own code, never internal_error', async (name) => {
		const response = await testApp.app.inject({ method: 'GET', url: DOMAIN_ERROR_PATH.replace(':name', name) });

		expect(readErrorCode(response.json())).not.toBe('internal_error');
	});

	// Drizzle wraps what the pool throws: the busy server is the cause of a failed statement.
	it('answers a busy server, wrapped as the cause of a failed statement, with server_busy and Retry-After', async () => {
		const response = await testApp.app.inject({ method: 'GET', url: WRAPPED_BUSY_PATH });

		expect(response.statusCode).toBe(503);
		expect(readErrorCode(response.json())).toBe('server_busy');
		expect(response.headers['retry-after']).toBe('1');
	});

	it('hides the detail of an unexpected error from the client and logs it', async () => {
		const response = await testApp.app.inject({ method: 'GET', url: FAILURE_PATH });
		const loggedErrors = testApp.readLogs().filter(isErrorLog);

		expect(response.statusCode).toBe(500);
		expect(errorResponseSchema.parse(response.json())).toEqual({
			error: { code: 'internal_error', message: 'Internal server error' },
		});
		expect(response.body).not.toContain(INTERNAL_DETAIL);
		expect(JSON.stringify(loggedErrors)).toContain(INTERNAL_DETAIL);
	});
});

function registerTestRoutes(app: FastifyInstance): void {
	const echoSchema = { body: z.object({ name: z.string().min(1) }) };

	app.withTypeProvider<ZodTypeProvider>().post(ECHO_PATH, { schema: echoSchema }, (request) => request.body);
	app.get(FAILURE_PATH, () => {
		throw new Error(INTERNAL_DETAIL);
	});
	app.get(WRAPPED_BUSY_PATH, () => {
		throw new Error('A database statement failed', {
			cause: new domainErrors.ServerBusyError('No connection came free'),
		});
	});
	app.get<{ Params: { name: string } }>(DOMAIN_ERROR_PATH, (request) => {
		throw domainErrorNamed(request.params.name);
	});
}

// Every domain error takes a message, but the restore's, which takes its conflicts.
function domainErrorNamed(name: string): Error {
	const errorClass: unknown = Object.entries(domainErrors).find(([key]) => key === name)?.[1];

	if (typeof errorClass !== 'function') {
		throw new TypeError(`No domain error named ${name}`);
	}

	const constructorArguments = errorClass === domainErrors.RestoreConflictError ? [[]] : ['A test failure'];
	const error: unknown = Reflect.construct(errorClass, constructorArguments);

	if (!(error instanceof Error)) {
		throw new TypeError(`${name} is not an error`);
	}

	return error;
}

function readErrorCode(body: unknown): string {
	return errorResponseSchema.parse(body).error.code;
}

function isErrorLog(line: Record<string, unknown>): boolean {
	return line['level'] === PINO_ERROR_LEVEL;
}
