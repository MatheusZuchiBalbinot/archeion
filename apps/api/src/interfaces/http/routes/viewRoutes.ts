import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { z } from 'zod';

import {
	API_PATHS,
	locatedNodePageSchema,
	nodeParamsSchema,
	nodeSchema,
	pageQuerySchema,
	searchQuerySchema,
	type LocatedNodePage,
	type NodeDto,
} from '@archeion/shared';

import type { SetStarred } from '../../../application/nodes/setStarred';
import type { ListRecent } from '../../../application/views/listRecent';
import type { ListShared } from '../../../application/views/listShared';
import type { ListStarred } from '../../../application/views/listStarred';
import type { LocatedPage } from '../../../application/views/locatedPage';
import type { SearchNodes } from '../../../application/views/searchNodes';
import { toLocatedNodeDto, toNodeDto } from '../nodeDto';
import { getCurrentUser } from '../session';

export type ViewRoutesOptions = {
	readonly setStarred: SetStarred;
	readonly listStarred: ListStarred;
	readonly listRecent: ListRecent;
	readonly listShared: ListShared;
	readonly searchNodes: SearchNodes;
};

type StarRoute = { Params: z.output<typeof nodeParamsSchema> };
type PageRoute = { Querystring: z.output<typeof pageQuerySchema> };
type SearchRoute = { Querystring: z.output<typeof searchQuerySchema> };

/**
 * Favorites, recent files, shared files and search: views of the signed-in person's drive across
 * folders. Registered inside a session scope.
 */
export async function viewRoutes(app: FastifyInstance, options: ViewRoutesOptions): Promise<void> {
	const starSchema = { params: nodeParamsSchema, response: { 200: nodeSchema } };
	const pageSchema = { querystring: pageQuerySchema, response: { 200: locatedNodePageSchema } };
	const searchSchema = { querystring: searchQuerySchema, response: { 200: locatedNodePageSchema } };

	// PUT and DELETE, so repeating either is harmless.
	app.put<StarRoute>(API_PATHS.nodeStar, { schema: starSchema }, (request) => handleStar(request, true));
	app.delete<StarRoute>(API_PATHS.nodeStar, { schema: starSchema }, (request) => handleStar(request, false));
	app.get<PageRoute>(API_PATHS.starred, { schema: pageSchema }, (request) => handlePage(request, options.listStarred));
	app.get<PageRoute>(API_PATHS.recent, { schema: pageSchema }, (request) => handlePage(request, options.listRecent));
	app.get<PageRoute>(API_PATHS.shared, { schema: pageSchema }, (request) => handlePage(request, options.listShared));
	app.get<SearchRoute>(API_PATHS.search, { schema: searchSchema }, handleSearch);

	async function handleStar(request: FastifyRequest<StarRoute>, isStarred: boolean): Promise<NodeDto> {
		const { id: ownerId } = getCurrentUser(request);
		const node = await options.setStarred({ ownerId, nodeId: request.params.nodeId, isStarred });

		return toNodeDto(node);
	}

	async function handlePage(request: FastifyRequest<PageRoute>, listPage: ListStarred | ListRecent | ListShared): Promise<LocatedNodePage> {
		const { id: ownerId } = getCurrentUser(request);
		const { cursor, limit } = request.query;

		return toPageDto(await listPage({ ownerId, cursor, limit }));
	}

	async function handleSearch(request: FastifyRequest<SearchRoute>): Promise<LocatedNodePage> {
		const { id: ownerId } = getCurrentUser(request);
		const { q, type, modifiedSince, cursor, limit } = request.query;
		const searchInput = {
			ownerId,
			text: q,
			type: type ?? null,
			modifiedSince: modifiedSince === undefined ? null : new Date(modifiedSince),
			cursor,
			limit,
		};

		return toPageDto(await options.searchNodes(searchInput));
	}
}

function toPageDto(page: LocatedPage): LocatedNodePage {
	return { items: page.items.map(toLocatedNodeDto), nextCursor: page.nextCursor };
}
