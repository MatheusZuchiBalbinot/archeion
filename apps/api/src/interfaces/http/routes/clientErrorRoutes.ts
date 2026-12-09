import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { z } from 'zod';

import { API_PATHS, clientErrorReportSchema, HTTP_STATUS } from '@archeion/shared';

import { RATE_LIMITS } from '../rateLimits';

type ReportRoute = { Body: z.output<typeof clientErrorReportSchema> };

/**
 * So a failure no one reported still leaves a trace. Open to anyone (the sign-in screen can break too), held by its
 * limiter and the same- origin check of every POST.
 */
export async function clientErrorRoutes(app: FastifyInstance): Promise<void> {
	const schema = { body: clientErrorReportSchema };

	app.post<ReportRoute>(
		API_PATHS.clientErrors,
		{ schema, config: { rateLimit: RATE_LIMITS.clientErrors } },
		handleReport,
	);

	async function handleReport(request: FastifyRequest<ReportRoute>, reply: FastifyReply): Promise<FastifyReply> {
		request.log.warn({ clientError: request.body.message }, 'a screen failed in the browser');

		return reply.code(HTTP_STATUS.noContent).send();
	}
}
