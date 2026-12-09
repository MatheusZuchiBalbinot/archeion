import { createJsonSchemaTransform, createJsonSchemaTransformObject } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { errorResponseSchema } from '@archeion/shared';

type Transform = ReturnType<typeof createJsonSchemaTransform>;

type TransformInput = Parameters<Transform>[0];

// The schemas the contract names once, under `components`, and points to from each route.
const contractSchemas = z.registry<{ id: string }>();

contractSchemas.add(errorResponseSchema, { id: 'ErrorResponse' });

const transformRoute = createJsonSchemaTransform({ schemaRegistry: contractSchemas });

// Changes when a route's shape does; `apps/api/openapi.json` is regenerated with it (`pnpm openapi`).
export const OPENAPI_DOCUMENT = {
	openapi: { info: { title: 'Archeion API', version: '1.0.0' } },
	transform: withErrorResponse,
	transformObject: createJsonSchemaTransformObject({ schemaRegistry: contractSchemas }),
};

// Declared as every operation's `default`, so a client built from the contract reads the `code` and knows the list of
// them.
function withErrorResponse(input: TransformInput): ReturnType<Transform> {
	// Typed as always there, but a route declared without a schema (the OAuth redirects) has none.
	const schema: TransformInput['schema'] | undefined = input.schema;
	const declared: unknown = schema?.response;
	const responses = typeof declared === 'object' && declared !== null ? declared : {};

	return transformRoute({ ...input, schema: { ...schema, response: { ...responses, default: errorResponseSchema } } });
}
