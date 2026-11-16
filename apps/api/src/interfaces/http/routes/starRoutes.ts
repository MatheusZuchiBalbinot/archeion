import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { z } from 'zod';

import { API_PATHS, nodeParamsSchema, nodeSchema, starNodesRequestSchema, starredNodesResponseSchema, type NodeDto } from '@archeion/shared';

import type { SetManyStarred } from '../../../application/nodes/setManyStarred';
import type { SetStarred } from '../../../application/nodes/setStarred';
import { toNodeDto } from '../nodeDto';
import { getCurrentUser } from '../session';

export type StarRoutesOptions = {
	readonly setStarred: SetStarred;
	readonly setManyStarred: SetManyStarred;
};

type NodeRoute = { Params: z.output<typeof nodeParamsSchema> };
type StarNodesRoute = { Body: z.output<typeof starNodesRequestSchema> };

/**
 * Starring and unstarring an item: PUT and DELETE, so repeating either is harmless; several items at
 * once go in one POST that says which, as harmless to repeat. Registered inside a session scope.
 */
export async function starRoutes(app: FastifyInstance, options: StarRoutesOptions): Promise<void> {
	const starSchema = { params: nodeParamsSchema, response: { 200: nodeSchema } };

	app.put<NodeRoute>(API_PATHS.nodeStar, { schema: starSchema }, (request) => handleStar(request, true));
	app.delete<NodeRoute>(API_PATHS.nodeStar, { schema: starSchema }, (request) => handleStar(request, false));
	app.post<StarNodesRoute>(
		API_PATHS.nodesStar,
		{ schema: { body: starNodesRequestSchema, response: { 200: starredNodesResponseSchema } } },
		handleStarMany,
	);

	async function handleStar(request: FastifyRequest<NodeRoute>, isStarred: boolean): Promise<NodeDto> {
		const { id: ownerId } = getCurrentUser(request);
		const node = await options.setStarred({ ownerId, nodeId: request.params.nodeId, isStarred });

		return toNodeDto(node);
	}

	async function handleStarMany(request: FastifyRequest<StarNodesRoute>): Promise<z.output<typeof starredNodesResponseSchema>> {
		const { id: ownerId } = getCurrentUser(request);
		const { nodeIds, isStarred } = request.body;
		const changed = await options.setManyStarred({ ownerId, nodeIds, isStarred });

		return { items: changed.map(toNodeDto) };
	}
}
