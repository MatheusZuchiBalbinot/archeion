import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

import { HTTP_STATUS } from '@archeion/shared';

import { UNMATCHED_ROUTE } from './logging';

// CloudWatch's embedded metric format, as the product events: the line declares the metrics, and no
// SDK call is made. The dimensions are the route template and the method, a set as small as the
// routes; never the raw path, the person or the status.
const METRIC_NAMESPACE = 'Archeion/Api';
const METRIC_DIMENSIONS = [['route', 'method']];
const METRICS = [
	{ Name: 'duration_ms', Unit: 'Milliseconds' },
	{ Name: 'server_errors', Unit: 'Count' },
];
const MESSAGE = 'request metrics';

/**
 * One metric line per answered request: how long it took and whether it failed on the server's side,
 * for the latency percentiles and the 5xx alarms of each route.
 */
export function registerRequestMetrics(app: FastifyInstance): void {
	app.addHook('onResponse', recordMetrics);

	async function recordMetrics(request: FastifyRequest, reply: FastifyReply): Promise<void> {
		const isServerError = reply.statusCode >= HTTP_STATUS.internalServerError;
		const fields = {
			route: request.routeOptions.url ?? UNMATCHED_ROUTE,
			method: request.method,
			duration_ms: Math.round(reply.elapsedTime),
			server_errors: isServerError ? 1 : 0,
		};

		request.log.info(
			{
				...fields,
				_aws: { Timestamp: Date.now(), CloudWatchMetrics: [{ Namespace: METRIC_NAMESPACE, Dimensions: METRIC_DIMENSIONS, Metrics: METRICS }] },
			},
			MESSAGE,
		);
	}
}
