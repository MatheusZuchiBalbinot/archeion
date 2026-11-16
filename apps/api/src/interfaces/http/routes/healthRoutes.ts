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

type HealthCheck = {
	readonly isDatabaseUp: boolean;
	readonly isWorkerAlive: boolean;
};

type CachedCheck = {
	readonly startedAt: number;
	readonly check: Promise<HealthCheck>;
};

// The route is public and never shed: however many calls arrive, the database is asked once in this
// long, the calls in between sharing the answer.
const HEALTH_CACHE_MS = 1000;

/**
 * `GET /api/health`: the running version, which the deploy smoke test checks, whether the database
 * answers and whether the worker beats. A 503 makes the CloudWatch health check alarm. A silent
 * worker is `degraded` with a 200: the API keeps serving, so it must stay in rotation, while the
 * background work waits.
 */
export async function healthRoutes(app: FastifyInstance, options: HealthRoutesOptions): Promise<void> {
	const schema = { response: { [HTTP_STATUS.ok]: healthResponseSchema, [HTTP_STATUS.serviceUnavailable]: healthResponseSchema } };

	let cached: CachedCheck | null = null;

	app.get(API_PATHS.health, { schema, config: { isNeverShed: true } }, handleHealth);

	async function handleHealth(_request: unknown, reply: FastifyReply): Promise<HealthResponse> {
		const { isDatabaseUp, isWorkerAlive } = await currentCheck();

		if (!isDatabaseUp) {
			reply.code(HTTP_STATUS.serviceUnavailable);

			return { status: 'degraded', version: options.version };
		}

		return { status: isWorkerAlive ? 'ok' : 'degraded', version: options.version };
	}

	function currentCheck(): Promise<HealthCheck> {
		const now = Date.now();
		const last = cached;
		const isFresh = last !== null && now - last.startedAt < HEALTH_CACHE_MS;

		if (isFresh) {
			return last.check;
		}

		const next = { startedAt: now, check: check() };

		cached = next;

		return next.check;
	}

	// The worker is asked only when the database answers: its heartbeat lives there.
	async function check(): Promise<HealthCheck> {
		const isDatabaseUp = await options.checkDatabase();

		if (!isDatabaseUp) {
			return { isDatabaseUp, isWorkerAlive: false };
		}

		return { isDatabaseUp, isWorkerAlive: await options.isWorkerAlive() };
	}
}
