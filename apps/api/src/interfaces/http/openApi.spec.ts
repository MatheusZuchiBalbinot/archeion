import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { ERROR_CODE } from '@archeion/shared';

import { buildTestApp, type TestApp } from '../../test/buildTestApp';

// Kept in the repository, so a change to a route's shape shows in review as a change to the contract.
const CONTRACT_FILE = '../../../openapi.json';

describe('the OpenAPI contract', () => {
	let testApp: TestApp;

	beforeEach(async () => {
		testApp = await buildTestApp();
	});

	afterEach(async () => {
		await testApp.close();
	});

	// After changing a route, `pnpm openapi` writes the new contract.
	it('matches the routes the app serves', async () => {
		await testApp.app.ready();

		await expect(`${JSON.stringify(testApp.app.swagger(), null, '\t')}\n`).toMatchFileSnapshot(CONTRACT_FILE);
	});

	// A client reads the error's `code`: every operation says which shape and which codes it may get.
	it('gives every operation the error response, with its codes', async () => {
		await testApp.app.ready();

		const document = openApiDocumentSchema.parse(testApp.app.swagger());
		const operations = Object.values(document.paths).flatMap((path) => Object.values(path));
		const errorCodes = document.components.schemas.ErrorResponse.properties.error.properties.code.enum;

		expect(operations.length).toBeGreaterThan(0);
		expect(errorCodes).toEqual(Object.values(ERROR_CODE));

		for (const operation of operations) {
			expect(operation.responses.default?.content['application/json'].schema.$ref).toBe(ERROR_RESPONSE_REF);
		}
	});
});

const ERROR_RESPONSE_REF = '#/components/schemas/ErrorResponse';

const errorBodySchema = z.object({
	properties: z.object({
		error: z.object({ properties: z.object({ code: z.object({ enum: z.array(z.string()) }) }) }),
	}),
});
const operationSchema = z.object({
	responses: z.object({
		default: z
			.object({ content: z.object({ 'application/json': z.object({ schema: z.object({ $ref: z.string() }) }) }) })
			.optional(),
	}),
});
const openApiDocumentSchema = z.object({
	paths: z.record(z.string(), z.record(z.string(), operationSchema)),
	components: z.object({ schemas: z.object({ ErrorResponse: errorBodySchema }) }),
});
