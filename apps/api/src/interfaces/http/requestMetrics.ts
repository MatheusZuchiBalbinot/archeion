import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

import { HTTP_STATUS } from '@archeion/shared';

import { UNMATCHED_ROUTE } from './logging';

// CloudWatch's embedded metric format: the line declares the metrics, with no SDK call. The dimensions are the route
// template and the method, never the raw path, the person or the status. The empty set adds the API as a whole, which
// the availability and latency alarms watch.
const METRIC_NAMESPACE = 'Archeion/Api';
const BY_ROUTE: ReadonlyArray<string> = ['route', 'method'];
const WHOLE_API: ReadonlyArray<string> = [];
const METRIC_DIMENSIONS = [BY_ROUTE, WHOLE_API];
const METRICS = [
	{ Name: 'duration_ms', Unit: 'Milliseconds' },
	{ Name: 'server_errors', Unit: 'Count' },
];
const MESSAGE = 'request metrics';

/** For the latency percentiles and the 5xx alarms of each route. */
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
				_aws: {
					Timestamp: Date.now(),
					CloudWatchMetrics: [{ Namespace: METRIC_NAMESPACE, Dimensions: METRIC_DIMENSIONS, Metrics: METRICS }],
				},
			},
			MESSAGE,
		);
	}
}
