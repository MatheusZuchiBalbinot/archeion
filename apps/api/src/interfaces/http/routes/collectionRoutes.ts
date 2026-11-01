import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { z } from 'zod';

import {
	API_PATHS,
	collectionItemParamsSchema,
	collectionListSchema,
	collectionParamsSchema,
	collectionRequestSchema,
	collectionSchema,
	locatedNodePageSchema,
	pageQuerySchema,
	type CollectionDto,
	type CollectionList,
	type LocatedNodePage,
} from '@archeion/shared';

import type { CollectionView } from '../../../application/collections/collectionRepository';
import type { ListCollectionItems } from '../../../application/collections/listCollectionItems';
import type { ManageCollections } from '../../../application/collections/manageCollections';
import { toLocatedNodeDto } from '../nodeDto';
import { getCurrentUser } from '../session';

export type CollectionRoutesOptions = {
	readonly manageCollections: ManageCollections;
	readonly listCollectionItems: ListCollectionItems;
};

type CreateRoute = { Body: z.output<typeof collectionRequestSchema> };
type CollectionRoute = { Params: z.output<typeof collectionParamsSchema> };
type RenameRoute = CollectionRoute & { Body: z.output<typeof collectionRequestSchema> };
type ItemsRoute = CollectionRoute & { Querystring: z.output<typeof pageQuerySchema> };
type ItemRoute = { Params: z.output<typeof collectionItemParamsSchema> };

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;

/**
 * The owner's collections: list, create, rename, delete, list one's items, and PUT or DELETE an
 * item in one (repeating either is harmless). Registered inside a session scope.
 */
export async function collectionRoutes(app: FastifyInstance, options: CollectionRoutesOptions): Promise<void> {
	const createSchema = { body: collectionRequestSchema, response: { [HTTP_CREATED]: collectionSchema } };
	const renameSchema = { params: collectionParamsSchema, body: collectionRequestSchema, response: { 200: collectionSchema } };
	const itemsSchema = { params: collectionParamsSchema, querystring: pageQuerySchema, response: { 200: locatedNodePageSchema } };
	const itemSchema = { params: collectionItemParamsSchema, response: { 200: collectionSchema } };

	app.get(API_PATHS.collections, { schema: { response: { 200: collectionListSchema } } }, handleList);
	app.post<CreateRoute>(API_PATHS.collections, { schema: createSchema }, handleCreate);
	app.patch<RenameRoute>(API_PATHS.collection, { schema: renameSchema }, handleRename);
	app.delete<CollectionRoute>(API_PATHS.collection, { schema: { params: collectionParamsSchema } }, handleDelete);
	app.get<ItemsRoute>(API_PATHS.collectionItems, { schema: itemsSchema }, handleItems);
	app.put<ItemRoute>(API_PATHS.collectionItem, { schema: itemSchema }, handleAddItem);
	app.delete<ItemRoute>(API_PATHS.collectionItem, { schema: itemSchema }, handleRemoveItem);

	async function handleList(request: FastifyRequest): Promise<CollectionList> {
		const collections = await options.manageCollections.list(getCurrentUser(request).id);

		return { items: collections.map(toCollectionDto) };
	}

	async function handleCreate(request: FastifyRequest<CreateRoute>, reply: FastifyReply): Promise<CollectionDto> {
		const { id: ownerId } = getCurrentUser(request);
		const collection = await options.manageCollections.create({ ownerId, name: request.body.name });

		reply.code(HTTP_CREATED);

		return toCollectionDto(collection);
	}

	async function handleRename(request: FastifyRequest<RenameRoute>): Promise<CollectionDto> {
		const { id: ownerId } = getCurrentUser(request);
		const target = { ownerId, collectionId: request.params.collectionId, name: request.body.name };

		return toCollectionDto(await options.manageCollections.rename(target));
	}

	async function handleDelete(request: FastifyRequest<CollectionRoute>, reply: FastifyReply): Promise<FastifyReply> {
		const { id: ownerId } = getCurrentUser(request);

		await options.manageCollections.remove({ ownerId, collectionId: request.params.collectionId, requestId: request.id });

		return reply.code(HTTP_NO_CONTENT).send();
	}

	async function handleItems(request: FastifyRequest<ItemsRoute>): Promise<LocatedNodePage> {
		const { id: ownerId } = getCurrentUser(request);
		const { cursor, limit } = request.query;
		const page = await options.listCollectionItems({ ownerId, collectionId: request.params.collectionId, cursor, limit });

		return { items: page.items.map(toLocatedNodeDto), nextCursor: page.nextCursor };
	}

	async function handleAddItem(request: FastifyRequest<ItemRoute>): Promise<CollectionDto> {
		const { id: ownerId } = getCurrentUser(request);

		return toCollectionDto(await options.manageCollections.addItem({ ownerId, ...request.params }));
	}

	async function handleRemoveItem(request: FastifyRequest<ItemRoute>): Promise<CollectionDto> {
		const { id: ownerId } = getCurrentUser(request);

		return toCollectionDto(await options.manageCollections.removeItem({ ownerId, ...request.params }));
	}
}

function toCollectionDto(collection: CollectionView): CollectionDto {
	return {
		id: collection.id,
		name: collection.name,
		itemCount: collection.itemCount,
		createdAt: collection.createdAt.toISOString(),
		updatedAt: collection.updatedAt.toISOString(),
	};
}
