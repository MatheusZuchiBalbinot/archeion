import type { FastifyInstance, FastifyReply } from 'fastify';

import { API_PATHS, healthResponseSchema, HTTP_STATUS, type HealthResponse } from '@archeion/shared';

export type HealthServices = {
	readonly checkDatabase: () => Promise<boolean>;
};

export type HealthRoutesOptions = HealthServices & {
	readonly version: string;
};

/**
 * `GET /api/health`: the running version, which the deploy smoke test checks, and whether the
 * database answers. A 503 makes the CloudWatch health check alarm.
 */
export async function healthRoutes(app: FastifyInstance, options: HealthRoutesOptions): Promise<void> {
	const schema = { response: { [HTTP_STATUS.ok]: healthResponseSchema, [HTTP_STATUS.serviceUnavailable]: healthResponseSchema } };

	app.get(API_PATHS.health, { schema, config: { isNeverShed: true } }, handleHealth);

	async function handleHealth(_request: unknown, reply: FastifyReply): Promise<HealthResponse> {
		const isDatabaseUp = await options.checkDatabase();

		if (!isDatabaseUp) {
			reply.code(HTTP_STATUS.serviceUnavailable);

			return { status: 'degraded', version: options.version };
		}

		return { status: 'ok', version: options.version };
	}
}
