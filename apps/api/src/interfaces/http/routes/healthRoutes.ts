import type { FastifyInstance, FastifyReply } from 'fastify';

import { API_PATHS, healthResponseSchema, HTTP_STATUS, type HealthResponse } from '@archeion/shared';

import type { IsWorkerAlive } from '../../../application/operations/workerLiveness';

export type HealthServices = {
	readonly checkDatabase: () => Promise<boolean>;
	readonly isWorkerAlive: IsWorkerAlive;
};

export type HealthRoutesOptions = HealthServices & {
	readonly version: string;
};

/**
 * `GET /api/health`: the running version, which the deploy smoke test checks, whether the database
 * answers and whether the worker beats. A 503 makes the CloudWatch health check alarm. A silent
 * worker is `degraded` with a 200: the API keeps serving, so it must stay in rotation, while the
 * background work waits.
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

		const isWorkerAlive = await options.isWorkerAlive();

		return { status: isWorkerAlive ? 'ok' : 'degraded', version: options.version };
	}
}
