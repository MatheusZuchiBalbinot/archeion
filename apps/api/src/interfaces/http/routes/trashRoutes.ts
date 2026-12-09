import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { z } from 'zod';

import {
	API_PATHS,
	deleteFromTrashRequestSchema,
	emptyTrashResponseSchema,
	itemTypeCountsSchema,
	nodeParamsSchema,
	restoreRequestSchema,
	restoreResponseSchema,
	trashedNodeResponseSchema,
	trashedNodesResponseSchema,
	trashNodesRequestSchema,
	trashPageSchema,
	trashQuerySchema,
	trashTypesQuerySchema,
	type ItemTypeCounts,
	type TrashPage,
} from '@archeion/shared';

import type { CountTrashTypes } from '../../../application/trash/countTrashTypes';
import type { DeleteFromTrash } from '../../../application/trash/deleteFromTrash';
import type { EmptyTrash } from '../../../application/trash/emptyTrash';
import type { ListTrash } from '../../../application/trash/listTrash';
import type { MoveManyToTrash } from '../../../application/trash/moveManyToTrash';
import type { MoveToTrash } from '../../../application/trash/moveToTrash';
import type { RestoreFromTrash } from '../../../application/trash/restoreFromTrash';
import { toNodeDto } from '../nodeDto';
import { getCurrentUser } from '../session';

export type TrashRoutesOptions = {
	readonly moveToTrash: MoveToTrash;
	readonly moveManyToTrash: MoveManyToTrash;
	readonly listTrash: ListTrash;
	readonly countTrashTypes: CountTrashTypes;
	readonly restoreFromTrash: RestoreFromTrash;
	readonly emptyTrash: EmptyTrash;
	readonly deleteFromTrash: DeleteFromTrash;
};

type TrashNodeRoute = { Params: z.output<typeof nodeParamsSchema> };
type TrashNodesRoute = { Body: z.output<typeof trashNodesRequestSchema> };
type ListTrashRoute = { Querystring: z.output<typeof trashQuerySchema> };
type TrashTypesRoute = { Querystring: z.output<typeof trashTypesQuerySchema> };
type RestoreRoute = { Body: z.output<typeof restoreRequestSchema> };
type DeleteRoute = { Body: z.output<typeof deleteFromTrashRequestSchema> };

export async function trashRoutes(app: FastifyInstance, options: TrashRoutesOptions): Promise<void> {
	app.post<TrashNodesRoute>(
		API_PATHS.nodesTrash,
		{ schema: { body: trashNodesRequestSchema, response: { 200: trashedNodesResponseSchema } } },
		handleTrashMany,
	);
	app.post<TrashNodeRoute>(
		API_PATHS.nodeTrash,
		{ schema: { params: nodeParamsSchema, response: { 200: trashedNodeResponseSchema } } },
		handleTrash,
	);
	app.get<ListTrashRoute>(
		API_PATHS.trash,
		{ schema: { querystring: trashQuerySchema, response: { 200: trashPageSchema } } },
		handleList,
	);
	app.get<TrashTypesRoute>(
		API_PATHS.trashTypes,
		{ schema: { querystring: trashTypesQuerySchema, response: { 200: itemTypeCountsSchema } } },
		handleTypes,
	);
	app.post<RestoreRoute>(
		API_PATHS.trashRestore,
		{ schema: { body: restoreRequestSchema, response: { 200: restoreResponseSchema } } },
		handleRestore,
	);
	app.post(API_PATHS.trashEmpty, { schema: { response: { 200: emptyTrashResponseSchema } } }, handleEmpty);
	app.post<DeleteRoute>(
		API_PATHS.trashDelete,
		{ schema: { body: deleteFromTrashRequestSchema, response: { 200: emptyTrashResponseSchema } } },
		handleDelete,
	);

	async function handleTrash(
		request: FastifyRequest<TrashNodeRoute>,
	): Promise<z.output<typeof trashedNodeResponseSchema>> {
		const { id: ownerId } = getCurrentUser(request);

		return options.moveToTrash({ ownerId, nodeId: request.params.nodeId, requestId: request.id });
	}

	async function handleTrashMany(
		request: FastifyRequest<TrashNodesRoute>,
	): Promise<z.output<typeof trashedNodesResponseSchema>> {
		const { id: ownerId } = getCurrentUser(request);
		const { batchIds, revokedLinkCount } = await options.moveManyToTrash({
			ownerId,
			nodeIds: request.body.nodeIds,
			requestId: request.id,
		});

		return { batchIds: [...batchIds], revokedLinkCount };
	}

	async function handleList(request: FastifyRequest<ListTrashRoute>): Promise<TrashPage> {
		const { id: ownerId } = getCurrentUser(request);
		const { q, type, sort, cursor, limit } = request.query;
		const listing = await options.listTrash({
			ownerId,
			text: q ?? null,
			type: type ?? null,
			sort,
			cursor: cursor ?? null,
			limit,
		});
		const items = listing.items.map((batch) => ({
			batchId: batch.id,
			node: toNodeDto(batch.root),
			trashedAt: batch.trashedAt.toISOString(),
			sizeBytes: batch.sizeBytes,
			origin: batch.origin,
		}));

		return { items, nextCursor: listing.nextCursor };
	}

	async function handleTypes(request: FastifyRequest<TrashTypesRoute>): Promise<ItemTypeCounts> {
		const { id: ownerId } = getCurrentUser(request);

		return { counts: await options.countTrashTypes({ ownerId, text: request.query.q ?? null }) };
	}

	async function handleRestore(request: FastifyRequest<RestoreRoute>): Promise<z.output<typeof restoreResponseSchema>> {
		const { id: ownerId } = getCurrentUser(request);
		const { items, revokedLinkCount } = await options.restoreFromTrash({
			ownerId,
			items: request.body.items,
			requestId: request.id,
		});

		return { items: items.map(toNodeDto), revokedLinkCount };
	}

	async function handleEmpty(request: FastifyRequest): Promise<z.output<typeof emptyTrashResponseSchema>> {
		const { id: ownerId } = getCurrentUser(request);

		return options.emptyTrash({ ownerId, requestId: request.id });
	}

	async function handleDelete(
		request: FastifyRequest<DeleteRoute>,
	): Promise<z.output<typeof emptyTrashResponseSchema>> {
		const { id: ownerId } = getCurrentUser(request);

		return options.deleteFromTrash({ ownerId, batchIds: request.body.batchIds, requestId: request.id });
	}
}
