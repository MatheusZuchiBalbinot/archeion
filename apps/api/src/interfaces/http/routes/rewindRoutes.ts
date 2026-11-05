import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { z } from 'zod';

import {
	API_PATHS,
	folderParamsSchema,
	rewindPlanSchema,
	rewindQuerySchema,
	rewindRequestSchema,
	rewindResultSchema,
	type RewindPlan,
	type RewindResult,
} from '@archeion/shared';

import type { RewindFolder } from '../../../application/rewind/rewindFolder';
import type { RewindItem } from '../../../application/rewind/rewindReader';
import { getCurrentUser } from '../session';

export type RewindRoutesOptions = {
	readonly rewindFolder: RewindFolder;
};

type PlanRoute = { Params: z.output<typeof folderParamsSchema>; Querystring: z.output<typeof rewindQuerySchema> };
type ApplyRoute = { Params: z.output<typeof folderParamsSchema>; Body: z.output<typeof rewindRequestSchema> };

/**
 * A folder back to a moment: `GET` says what would change, `POST` does it. Registered inside a
 * session scope.
 */
export async function rewindRoutes(app: FastifyInstance, options: RewindRoutesOptions): Promise<void> {
	const planSchema = { params: folderParamsSchema, querystring: rewindQuerySchema, response: { 200: rewindPlanSchema } };
	const applySchema = { params: folderParamsSchema, body: rewindRequestSchema, response: { 200: rewindResultSchema } };

	app.get<PlanRoute>(API_PATHS.folderRewind, { schema: planSchema }, handlePlan);
	app.post<ApplyRoute>(API_PATHS.folderRewind, { schema: applySchema }, handleApply);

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

	async function handleApply(request: FastifyRequest<ApplyRoute>): Promise<RewindResult> {
		const { id: ownerId } = getCurrentUser(request);

		return options.rewindFolder.apply({ ownerId, folderId: request.params.folderId, at: new Date(request.body.at), requestId: request.id });
	}
}

// Which version comes back stays in the API: the page names the files, not their contents.
function toItemDto(item: RewindItem): RewindItem {
	return { id: item.id, name: item.name, kind: item.kind };
}
