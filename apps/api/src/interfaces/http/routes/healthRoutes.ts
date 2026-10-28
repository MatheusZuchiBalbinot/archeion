import type { FastifyInstance, FastifyReply } from 'fastify';

import { API_PATHS, healthResponseSchema, type HealthResponse } from '@archeion/shared';

export type HealthRoutesOptions = {
	readonly version: string;
	readonly checkDatabase: () => Promise<boolean>;
};

const HTTP_OK = 200;
const HTTP_SERVICE_UNAVAILABLE = 503;

/**
 * `GET /api/health`: the running version, which the deploy smoke test checks, and whether the
 * database answers. A 503 makes the CloudWatch health check alarm (PLAN.md, Fase 5).
 */
export async function healthRoutes(app: FastifyInstance, options: HealthRoutesOptions): Promise<void> {
	const schema = { response: { [HTTP_OK]: healthResponseSchema, [HTTP_SERVICE_UNAVAILABLE]: healthResponseSchema } };

	app.get(API_PATHS.health, { schema }, handleHealth);

	async function handleHealth(_request: unknown, reply: FastifyReply): Promise<HealthResponse> {
		const isDatabaseUp = await options.checkDatabase();

		if (!isDatabaseUp) {
			reply.code(HTTP_SERVICE_UNAVAILABLE);

			return { status: 'degraded', version: options.version };
		}

		return { status: 'ok', version: options.version };
	}
}
