import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { z } from 'zod';

import {
	API_PATHS,
	folderParamsSchema,
	HTTP_STATUS,
	rewindJobParamsSchema,
	rewindJobSchema,
	rewindJobStartedSchema,
	rewindPlanSchema,
	rewindQuerySchema,
	rewindRequestSchema,
	type RewindJob,
	type RewindPlan,
} from '@archeion/shared';

import type { GetRewindJob } from '../../../application/rewind/getRewindJob';
import type { RequestRewind } from '../../../application/rewind/requestRewind';
import type { RewindFolder } from '../../../application/rewind/rewindFolder';
import type { RewindItem } from '../../../application/rewind/rewindReader';
import { RATE_LIMITS } from '../rateLimits';
import { getCurrentUser } from '../session';

export type RewindRoutesOptions = {
	readonly rewindFolder: Pick<RewindFolder, 'plan'>;
	readonly requestRewind: RequestRewind;
	readonly getRewindJob: GetRewindJob;
};

type PlanRoute = { Params: z.output<typeof folderParamsSchema>; Querystring: z.output<typeof rewindQuerySchema> };
type ApplyRoute = { Params: z.output<typeof folderParamsSchema>; Body: z.output<typeof rewindRequestSchema> };
type JobRoute = { Params: z.output<typeof rewindJobParamsSchema> };

/**
 * A folder back to a moment: `GET` says what would change; `POST` takes the plan the person confirmed
 * and answers 202 at once, as the worker runs it; the job says how it went. Registered inside a
 * session scope.
 */
export async function rewindRoutes(app: FastifyInstance, options: RewindRoutesOptions): Promise<void> {
	const planSchema = { params: folderParamsSchema, querystring: rewindQuerySchema, response: { 200: rewindPlanSchema } };
	const applySchema = { params: folderParamsSchema, body: rewindRequestSchema, response: { [HTTP_STATUS.accepted]: rewindJobStartedSchema } };
	const jobSchema = { params: rewindJobParamsSchema, response: { 200: rewindJobSchema } };

	app.get<PlanRoute>(API_PATHS.folderRewind, { schema: planSchema, config: { rateLimit: RATE_LIMITS.rewindPlan } }, handlePlan);
	app.post<ApplyRoute>(API_PATHS.folderRewind, { schema: applySchema, config: { rateLimit: RATE_LIMITS.rewind } }, handleApply);
	app.get<JobRoute>(API_PATHS.rewindJob, { schema: jobSchema }, handleJob);

	async function handlePlan(request: FastifyRequest<PlanRoute>): Promise<RewindPlan> {
		const { id: ownerId } = getCurrentUser(request);
		const plan = await options.rewindFolder.plan({ ownerId, folderId: request.params.folderId, at: new Date(request.query.at) });

		return {
			at: plan.at.toISOString(),
			versions: plan.versions.map(toItemDto),
			restores: [...plan.restores],
			removals: plan.removals.map(toItemDto),
		};
	}

	async function handleApply(request: FastifyRequest<ApplyRoute>, reply: FastifyReply): Promise<z.output<typeof rewindJobStartedSchema>> {
		const { id: ownerId } = getCurrentUser(request);
		const { at, itemIds } = request.body;
		const jobId = await options.requestRewind({ ownerId, folderId: request.params.folderId, at: new Date(at), itemIds, requestId: request.id });

		reply.code(HTTP_STATUS.accepted);

		return { jobId };
	}

	async function handleJob(request: FastifyRequest<JobRoute>): Promise<RewindJob> {
		return options.getRewindJob({ ownerId: getCurrentUser(request).id, jobId: request.params.jobId });
	}
}

// Which version comes back stays in the API: the page names the files, not their contents.
function toItemDto(item: RewindItem): RewindItem {
	return { id: item.id, name: item.name, kind: item.kind };
}
