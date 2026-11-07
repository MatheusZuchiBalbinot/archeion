import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { z } from 'zod';

import { API_PATHS, nodeParamsSchema, nodeSchema, type NodeDto } from '@archeion/shared';

import type { SetStarred } from '../../../application/nodes/setStarred';
import { toNodeDto } from '../nodeDto';
import { getCurrentUser } from '../session';

export type StarRoutesOptions = {
	readonly setStarred: SetStarred;
};

type NodeRoute = { Params: z.output<typeof nodeParamsSchema> };

/**
 * Starring and unstarring an item: PUT and DELETE, so repeating either is harmless. Registered inside
 * a session scope.
 */
export async function starRoutes(app: FastifyInstance, options: StarRoutesOptions): Promise<void> {
	const starSchema = { params: nodeParamsSchema, response: { 200: nodeSchema } };

	app.put<NodeRoute>(API_PATHS.nodeStar, { schema: starSchema }, (request) => handleStar(request, true));
	app.delete<NodeRoute>(API_PATHS.nodeStar, { schema: starSchema }, (request) => handleStar(request, false));

	async function handleStar(request: FastifyRequest<NodeRoute>, isStarred: boolean): Promise<NodeDto> {
		const { id: ownerId } = getCurrentUser(request);
		const node = await options.setStarred({ ownerId, nodeId: request.params.nodeId, isStarred });

		return toNodeDto(node);
	}
}
