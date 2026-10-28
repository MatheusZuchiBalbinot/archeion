import { randomUUID } from 'node:crypto';
import type { Writable } from 'node:stream';
import Fastify, { type FastifyInstance } from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';

import type { Config } from '../../config';
import { healthRoutes } from './routes/healthRoutes';
import { registerErrorHandling } from './errorHandling';
import { buildLoggerOptions } from './logging';

export type BuildAppInput = {
	readonly config: Config;
	// Where the JSON logs go; stdout when absent. Tests pass a stream to read them.
	readonly logStream?: Writable;
};

// The API only exchanges small JSON: files go straight between the browser and S3.
const BODY_LIMIT_BYTES = 64 * 1024;

/**
 * Builds the Fastify app with every route registered, ready to listen or to be injected in tests.
 */
export async function buildApp(input: BuildAppInput): Promise<FastifyInstance> {
	const { config, logStream } = input;
	const loggerInput = { level: config.logLevel, stream: logStream };
	const logger = buildLoggerOptions(loggerInput);
	const app = Fastify({ logger, bodyLimit: BODY_LIMIT_BYTES, genReqId: () => randomUUID() });

	app.setValidatorCompiler(validatorCompiler);
	app.setSerializerCompiler(serializerCompiler);
	registerErrorHandling(app);
	await app.register(healthRoutes, { version: config.version });

	return app;
}
