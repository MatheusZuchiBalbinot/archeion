import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';

import { API_PATHS, healthResponseSchema } from '@archeion/shared';

export type HealthRoutesOptions = {
	readonly version: string;
};

/**
 * `GET /api/health`: liveness plus the running version, which the deploy smoke test checks.
 */
export async function healthRoutes(app: FastifyInstance, options: HealthRoutesOptions): Promise<void> {
	const schema = { response: { 200: healthResponseSchema } };

	app.withTypeProvider<ZodTypeProvider>().get(API_PATHS.health, { schema }, () => ({ status: 'ok' as const, version: options.version }));
}
