import type { Writable } from 'node:stream';
import type { FastifyRequest, FastifyServerOptions } from 'fastify';

import type { LogLevel } from '../../config';
import { LOG_SERIALIZERS } from '../../lib/logSerializers';

export type LoggerInput = {
	readonly level: LogLevel;
	readonly stream: Writable | undefined;
};

type RequestLog = {
	id: string;
	method: string;
	route: string;
};

// Requests that matched no route have no template to log.
export const UNMATCHED_ROUTE = 'unmatched';

/**
 * By the route template, never the raw URL, which can carry a share link's token; without headers or IP. A database
 * error goes without the values of its statement.
 */
export function buildLoggerOptions(input: LoggerInput): FastifyServerOptions['logger'] {
	return { level: input.level, stream: input.stream, serializers: { ...LOG_SERIALIZERS, req: serializeRequest } };
}

function serializeRequest(request: FastifyRequest): RequestLog {
	return { id: request.id, method: request.method, route: request.routeOptions.url ?? UNMATCHED_ROUTE };
}
