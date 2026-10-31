import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { z } from 'zod';

import {
	API_PATHS,
	driveActivityPageSchema,
	locatedNodePageSchema,
	nodeActivitySchema,
	nodeParamsSchema,
	nodeSchema,
	pageQuerySchema,
	searchQuerySchema,
	storageInsightsSchema,
	type DriveActivityPage,
	type DriveEvent,
	type LocatedNodePage,
	type NodeActivity,
	type NodeDto,
	type NodeEventDto,
	type StorageInsights,
} from '@archeion/shared';

import type { ListDriveActivity } from '../../../application/activity/listDriveActivity';
import type { ListNodeActivity } from '../../../application/activity/listNodeActivity';
import type { NodeEvent } from '../../../application/activity/nodeEventLog';
import type { SetStarred } from '../../../application/nodes/setStarred';
import type { GetStorageInsights } from '../../../application/views/getStorageInsights';
import type { ListRecent } from '../../../application/views/listRecent';
import type { ListShared } from '../../../application/views/listShared';
import type { ListStarred } from '../../../application/views/listStarred';
import type { LocatedPage } from '../../../application/views/locatedPage';
import type { ActivityEntry } from '../../../application/views/nodeViews';
import type { SearchNodes } from '../../../application/views/searchNodes';
import { toLocatedNodeDto, toNodeDto } from '../nodeDto';
import { getCurrentUser } from '../session';

export type ViewRoutesOptions = {
	readonly setStarred: SetStarred;
	readonly listStarred: ListStarred;
	readonly listRecent: ListRecent;
	readonly listShared: ListShared;
	readonly searchNodes: SearchNodes;
	readonly listNodeActivity: ListNodeActivity;
	readonly getStorageInsights: GetStorageInsights;
	readonly listDriveActivity: ListDriveActivity;
};

// The routes about one item: its star and its activity.
type StarRoute = { Params: z.output<typeof nodeParamsSchema> };
type PageRoute = { Querystring: z.output<typeof pageQuerySchema> };
type SearchRoute = { Querystring: z.output<typeof searchQuerySchema> };

/**
 * Favorites, recent files, shared files, search and where the space goes: views of the signed-in person's drive across
 * folders. Registered inside a session scope.
 */
export async function viewRoutes(app: FastifyInstance, options: ViewRoutesOptions): Promise<void> {
	const starSchema = { params: nodeParamsSchema, response: { 200: nodeSchema } };
	const pageSchema = { querystring: pageQuerySchema, response: { 200: locatedNodePageSchema } };
	const activitySchema = { params: nodeParamsSchema, response: { 200: nodeActivitySchema } };
	const searchSchema = { querystring: searchQuerySchema, response: { 200: locatedNodePageSchema } };

	// PUT and DELETE, so repeating either is harmless.
	app.put<StarRoute>(API_PATHS.nodeStar, { schema: starSchema }, (request) => handleStar(request, true));
	app.delete<StarRoute>(API_PATHS.nodeStar, { schema: starSchema }, (request) => handleStar(request, false));
	app.get<PageRoute>(API_PATHS.starred, { schema: pageSchema }, (request) => handlePage(request, options.listStarred));
	app.get<PageRoute>(API_PATHS.recent, { schema: pageSchema }, (request) => handlePage(request, options.listRecent));
	app.get<PageRoute>(API_PATHS.shared, { schema: pageSchema }, (request) => handlePage(request, options.listShared));
	app.get<SearchRoute>(API_PATHS.search, { schema: searchSchema }, handleSearch);
	app.get<StarRoute>(API_PATHS.nodeActivity, { schema: activitySchema }, handleActivity);
	app.get<PageRoute>(
		API_PATHS.activity,
		{ schema: { querystring: pageQuerySchema, response: { 200: driveActivityPageSchema } } },
		handleDriveActivity,
	);
	app.get(API_PATHS.storageInsights, { schema: { response: { 200: storageInsightsSchema } } }, handleStorage);

	async function handleActivity(request: FastifyRequest<StarRoute>): Promise<NodeActivity> {
		const { id: ownerId } = getCurrentUser(request);
		const events = await options.listNodeActivity({ ownerId, nodeId: request.params.nodeId });

		return { items: events.map(toNodeEventDto) };
	}

	async function handleDriveActivity(request: FastifyRequest<PageRoute>): Promise<DriveActivityPage> {
		const { id: ownerId } = getCurrentUser(request);
		const { cursor, limit } = request.query;
		const page = await options.listDriveActivity({ ownerId, cursor, limit });

		return { items: page.items.map(toDriveEventDto), nextCursor: page.nextCursor };
	}

	async function handleStorage(request: FastifyRequest): Promise<StorageInsights> {
		const insights = await options.getStorageInsights(getCurrentUser(request).id);

		return {
			largest: insights.largest.map(toLocatedNodeDto),
			stale: insights.stale.map(toLocatedNodeDto),
			duplicates: insights.duplicates.map((group) => ({ items: group.map(toLocatedNodeDto) })),
			byFolder: [...insights.byFolder],
		};
	}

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

function toDriveEventDto(entry: ActivityEntry): DriveEvent {
	return { id: entry.sortKey.eventId, event: toNodeEventDto(entry.event), item: toLocatedNodeDto(entry) };
}

function toPageDto(page: LocatedPage): LocatedNodePage {
	return { items: page.items.map(toLocatedNodeDto), nextCursor: page.nextCursor };
}

function toNodeEventDto(event: NodeEvent): NodeEventDto {
	return { kind: event.kind, at: event.at.toISOString(), name: event.name, folder: event.folder };
}
