import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { z } from 'zod';

import {
	API_PATHS,
	childrenQuerySchema,
	createFolderRequestSchema,
	folderParamsSchema,
	folderPathSchema,
	folderSchema,
	HTTP_STATUS,
	movedNodesResponseSchema,
	moveNodesRequestSchema,
	nodePageSchema,
	nodeParamsSchema,
	nodeSchema,
	setFolderColorRequestSchema,
	updateNodeRequestSchema,
	type FolderDto,
	type FolderPath,
	type NodeDto,
	type NodePage,
} from '@archeion/shared';

import type { CreateFolder } from '../../../application/folders/createFolder';
import type { GetFolderPath } from '../../../application/folders/getFolderPath';
import type { ListFolderChildren } from '../../../application/folders/listFolderChildren';
import type { MoveNodes } from '../../../application/nodes/moveNodes';
import type { SetFolderColor } from '../../../application/nodes/setFolderColor';
import type { UpdateNode } from '../../../application/nodes/updateNode';
import { toFolderDto, toNodeDto } from '../nodeDto';
import { getCurrentUser } from '../session';

export type FolderRoutesOptions = {
	readonly createFolder: CreateFolder;
	readonly listFolderChildren: ListFolderChildren;
	readonly getFolderPath: GetFolderPath;
	readonly updateNode: UpdateNode;
	readonly moveNodes: MoveNodes;
	readonly setFolderColor: SetFolderColor;
};

// Fastify validates with these schemas before the handler runs, and hands it the parsed values.
type CreateFolderRoute = { Body: z.output<typeof createFolderRequestSchema> };
type ListChildrenRoute = { Params: z.output<typeof folderParamsSchema>; Querystring: z.output<typeof childrenQuerySchema> };
type FolderPathRoute = { Params: z.output<typeof folderParamsSchema> };
type FolderColorRoute = { Params: z.output<typeof folderParamsSchema>; Body: z.output<typeof setFolderColorRequestSchema> };
type MoveNodesRoute = { Body: z.output<typeof moveNodesRequestSchema> };
type UpdateNodeRoute = { Params: z.output<typeof nodeParamsSchema>; Body: z.output<typeof updateNodeRequestSchema> };

/**
 * Folders, and the files listed in them, of the signed-in person. Registered inside a session scope; every use case is scoped
 * to the current user, so someone else's folder answers 404, never 403.
 */
export async function folderRoutes(app: FastifyInstance, options: FolderRoutesOptions): Promise<void> {
	const createSchema = { body: createFolderRequestSchema, response: { [HTTP_STATUS.created]: folderSchema } };
	const listSchema = { params: folderParamsSchema, querystring: childrenQuerySchema, response: { 200: nodePageSchema } };
	const pathSchema = { params: folderParamsSchema, response: { 200: folderPathSchema } };
	const colorSchema = { params: folderParamsSchema, body: setFolderColorRequestSchema, response: { 200: folderSchema } };
	const updateSchema = { params: nodeParamsSchema, body: updateNodeRequestSchema, response: { 200: nodeSchema } };

	app.post<CreateFolderRoute>(API_PATHS.folders, { schema: createSchema }, handleCreate);
	app.get<ListChildrenRoute>(API_PATHS.folderChildren, { schema: listSchema }, handleListChildren);
	app.get<FolderPathRoute>(API_PATHS.folderPath, { schema: pathSchema }, handlePath);
	app.patch<UpdateNodeRoute>(API_PATHS.node, { schema: updateSchema }, handleUpdate);
	app.post<MoveNodesRoute>(
		API_PATHS.nodesMove,
		{ schema: { body: moveNodesRequestSchema, response: { 200: movedNodesResponseSchema } } },
		handleMoveMany,
	);
	// PUT: setting the same color twice changes nothing.
	app.put<FolderColorRoute>(API_PATHS.folderColor, { schema: colorSchema }, handleColor);

	async function handleColor(request: FastifyRequest<FolderColorRoute>): Promise<FolderDto> {
		const { id: ownerId } = getCurrentUser(request);
		const folder = await options.setFolderColor({ ownerId, folderId: request.params.folderId, color: request.body.color });

		return toFolderDto(folder);
	}

	async function handleCreate(request: FastifyRequest<CreateFolderRoute>, reply: FastifyReply): Promise<FolderDto> {
		const { id: ownerId } = getCurrentUser(request);
		const folder = await options.createFolder({ ownerId, parentId: request.body.parentId, name: request.body.name });

		reply.code(HTTP_STATUS.created);

		return toFolderDto(folder);
	}

	async function handleListChildren(request: FastifyRequest<ListChildrenRoute>): Promise<NodePage> {
		const { id: ownerId } = getCurrentUser(request);
		const { cursor, limit, sort, direction, q, type } = request.query;
		const filter = { text: q ?? null, type: type ?? null };
		const listInput = { ownerId, folderId: request.params.folderId, order: { field: sort, direction }, filter, cursor, limit };
		const page = await options.listFolderChildren(listInput);

		return { items: page.items.map(toNodeDto), nextCursor: page.nextCursor, childCounts: Object.fromEntries(page.childCounts) };
	}

	async function handlePath(request: FastifyRequest<FolderPathRoute>): Promise<FolderPath> {
		const { id: ownerId } = getCurrentUser(request);
		const ancestry = await options.getFolderPath({ ownerId, folderId: request.params.folderId });

		return { items: ancestry.map(toFolderDto) };
	}

	async function handleUpdate(request: FastifyRequest<UpdateNodeRoute>): Promise<NodeDto> {
		const { id: ownerId } = getCurrentUser(request);
		const updateInput = { ownerId, nodeId: request.params.nodeId, name: request.body.name, parentId: request.body.parentId };
		const node = await options.updateNode(updateInput);

		return toNodeDto(node);
	}

	async function handleMoveMany(request: FastifyRequest<MoveNodesRoute>): Promise<z.output<typeof movedNodesResponseSchema>> {
		const { id: ownerId } = getCurrentUser(request);
		const moved = await options.moveNodes({ ownerId, nodeIds: request.body.nodeIds, parentId: request.body.parentId });

		return { items: moved.map(toNodeDto) };
	}
}
