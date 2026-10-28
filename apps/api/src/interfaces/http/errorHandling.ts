import type { FastifyError, FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { hasZodFastifySchemaValidationErrors } from 'fastify-type-provider-zod';

import type { ErrorCode, ErrorResponse } from '@archeion/shared';

const HTTP_STATUS = {
	badRequest: 400,
	notFound: 404,
	internalServerError: 500,
} as const;

// Client errors Fastify raises on its own (malformed JSON, body over the limit, wrong
// content type). Anything else in the 4xx range falls back to `bad_request`.
const FRAMEWORK_ERROR_CODES: ReadonlyMap<number, ErrorCode> = new Map([
	[413, 'payload_too_large'],
	[415, 'unsupported_media_type'],
]);

/**
 * The single place where errors become HTTP responses with the `{ error: { code, message } }` shape.
 */
export function registerErrorHandling(app: FastifyInstance): void {
	app.setNotFoundHandler(handleNotFound);
	app.setErrorHandler(handleError);
}

function handleNotFound(_request: FastifyRequest, reply: FastifyReply): FastifyReply {
	return reply.code(HTTP_STATUS.notFound).send(buildErrorResponse('not_found', 'Route not found'));
}

function handleError(error: FastifyError, request: FastifyRequest, reply: FastifyReply): FastifyReply {
	if (hasZodFastifySchemaValidationErrors(error)) {
		return reply.code(HTTP_STATUS.badRequest).send(buildErrorResponse('validation_failed', 'Request validation failed'));
	}

	const statusCode = error.statusCode ?? HTTP_STATUS.internalServerError;
	const isClientError = statusCode >= HTTP_STATUS.badRequest && statusCode < HTTP_STATUS.internalServerError;

	if (isClientError) {
		const code = FRAMEWORK_ERROR_CODES.get(statusCode) ?? 'bad_request';

		return reply.code(statusCode).send(buildErrorResponse(code, error.message));
	}

	// The detail stays in the log; the client only learns that something failed.
	request.log.error({ err: error }, 'unhandled error');

	return reply.code(HTTP_STATUS.internalServerError).send(buildErrorResponse('internal_error', 'Internal server error'));
}

function buildErrorResponse(code: ErrorCode, message: string): ErrorResponse {
	return { error: { code, message } };
}
