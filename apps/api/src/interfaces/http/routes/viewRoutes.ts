import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { z } from 'zod';

import {
	activityQuerySchema,
	API_PATHS,
	contentSearchQuerySchema,
	contentSearchResultSchema,
	driveActivityPageSchema,
	locatedNodePageSchema,
	nodeActivitySchema,
	nodeDetailsSchema,
	nodeParamsSchema,
	nodeSchema,
	pageQuerySchema,
	photoPageSchema,
	searchQuerySchema,
	sharedSummarySchema,
	similarNamesSchema,
	storageInsightsSchema,
	type ContentSearchResult,
	type DriveActivityPage,
	type DriveEvent,
	type LocatedNodePage,
	type NodeActivity,
	type NodeDetails,
	type NodeDto,
	type NodeEventDto,
	type PhotoDto,
	type PhotoPage,
	type SharedSummary,
	type SimilarNames,
	type StorageInsights,
} from '@archeion/shared';

import type { ActivityEntry } from '../../../application/activity/activityReads';
import type { ListDriveActivity } from '../../../application/activity/listDriveActivity';
import type { ListNodeActivity } from '../../../application/activity/listNodeActivity';
import type { SetStarred } from '../../../application/nodes/setStarred';
import type { LocatedPage } from '../../../application/shared/locatedPage';
import type { NodeEvent } from '../../../application/shared/nodeEventLog';
import type { ProductEvents } from '../../../application/shared/productEvents';
import type { PhotoEntry } from '../../../application/views/driveViews';
import type { GetNodeDetails } from '../../../application/views/getNodeDetails';
import type { GetStorageInsights } from '../../../application/views/getStorageInsights';
import type { ListPhotos } from '../../../application/views/listPhotos';
import type { ListRecent } from '../../../application/views/listRecent';
import type { ListShared } from '../../../application/views/listShared';
import type { ListStarred } from '../../../application/views/listStarred';
import type { SearchFileContents } from '../../../application/views/searchFileContents';
import type { SearchNodes } from '../../../application/views/searchNodes';
import type { SearchSimilarNames } from '../../../application/views/searchSimilarNames';
import type { SummarizeShared } from '../../../application/views/summarizeShared';
import { toLocatedNodeDto, toNodeDto } from '../nodeDto';
import { getCurrentUser } from '../session';

export type ViewRoutesOptions = {
	readonly setStarred: SetStarred;
	readonly listStarred: ListStarred;
	readonly listRecent: ListRecent;
	readonly listShared: ListShared;
	readonly summarizeShared: SummarizeShared;
	readonly searchSimilarNames: SearchSimilarNames;
	readonly searchNodes: SearchNodes;
	readonly listNodeActivity: ListNodeActivity;
	readonly getNodeDetails: GetNodeDetails;
	readonly getStorageInsights: GetStorageInsights;
	readonly listDriveActivity: ListDriveActivity;
	readonly searchFileContents: SearchFileContents;
	readonly listPhotos: ListPhotos;
	readonly productEvents: ProductEvents;
};

// The routes about one item: its star, its activity and its details.
// The best text matches only: the search page shows them beside the name matches.
const CONTENT_SEARCH_LIMIT = 20;

type StarRoute = { Params: z.output<typeof nodeParamsSchema> };
type PageRoute = { Querystring: z.output<typeof pageQuerySchema> };
type DriveActivityRoute = { Querystring: z.output<typeof activityQuerySchema> };
type SearchRoute = { Querystring: z.output<typeof searchQuerySchema> };
type ContentSearchRoute = { Querystring: z.output<typeof contentSearchQuerySchema> };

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
	app.get(API_PATHS.sharedSummary, { schema: { response: { 200: sharedSummarySchema } } }, handleSharedSummary);
	app.get<SearchRoute>(API_PATHS.search, { schema: searchSchema }, handleSearch);
	app.get<ContentSearchRoute>(
		API_PATHS.searchContent,
		{ schema: { querystring: contentSearchQuerySchema, response: { 200: contentSearchResultSchema } } },
		handleContentSearch,
	);
	app.get<ContentSearchRoute>(
		API_PATHS.searchSimilar,
		{ schema: { querystring: contentSearchQuerySchema, response: { 200: similarNamesSchema } } },
		handleSimilarNames,
	);
	app.get<StarRoute>(API_PATHS.nodeActivity, { schema: activitySchema }, handleActivity);
	app.get<StarRoute>(API_PATHS.nodeDetails, { schema: { params: nodeParamsSchema, response: { 200: nodeDetailsSchema } } }, handleDetails);
	app.get<DriveActivityRoute>(
		API_PATHS.activity,
		{ schema: { querystring: activityQuerySchema, response: { 200: driveActivityPageSchema } } },
		handleDriveActivity,
	);
	app.get<PageRoute>(API_PATHS.photos, { schema: { querystring: pageQuerySchema, response: { 200: photoPageSchema } } }, handlePhotos);
	app.get(API_PATHS.storageInsights, { schema: { response: { 200: storageInsightsSchema } } }, handleStorage);

	async function handleActivity(request: FastifyRequest<StarRoute>): Promise<NodeActivity> {
		const { id: ownerId } = getCurrentUser(request);
		const events = await options.listNodeActivity({ ownerId, nodeId: request.params.nodeId });

		return { items: events.map(toNodeEventDto) };
	}

	async function handleDetails(request: FastifyRequest<StarRoute>): Promise<NodeDetails> {
		const { id: ownerId } = getCurrentUser(request);

		return options.getNodeDetails({ ownerId, nodeId: request.params.nodeId });
	}

	async function handlePhotos(request: FastifyRequest<PageRoute>): Promise<PhotoPage> {
		const { id: ownerId } = getCurrentUser(request);
		const { cursor, limit } = request.query;
		const page = await options.listPhotos({ ownerId, cursor, limit });

		return { items: page.items.map(toPhotoDto), nextCursor: page.nextCursor };
	}

	async function handleContentSearch(request: FastifyRequest<ContentSearchRoute>): Promise<ContentSearchResult> {
		const { id: ownerId } = getCurrentUser(request);
		const matches = await options.searchFileContents({ ownerId, text: request.query.q, scope: { kind: 'everywhere' }, limit: CONTENT_SEARCH_LIMIT });

		options.productEvents.record({ name: 'search_performed', ownerId, scope: 'content', hasResults: matches.length > 0 });

		return { items: matches.map((match) => ({ item: toLocatedNodeDto(match), snippet: [...match.snippet] })) };
	}

	async function handleSimilarNames(request: FastifyRequest<ContentSearchRoute>): Promise<SimilarNames> {
		const { id: ownerId } = getCurrentUser(request);
		const entries = await options.searchSimilarNames({ ownerId, text: request.query.q });

		return { items: entries.map(toLocatedNodeDto) };
	}

	async function handleDriveActivity(request: FastifyRequest<DriveActivityRoute>): Promise<DriveActivityPage> {
		const { id: ownerId } = getCurrentUser(request);
		const { cursor, limit, kind } = request.query;
		const page = await options.listDriveActivity({ ownerId, cursor, limit, kind });

		return { items: page.items.map(toDriveEventDto), nextCursor: page.nextCursor };
	}

	async function handleSharedSummary(request: FastifyRequest): Promise<SharedSummary> {
		return options.summarizeShared(getCurrentUser(request).id);
	}

	async function handleStorage(request: FastifyRequest): Promise<StorageInsights> {
		const insights = await options.getStorageInsights(getCurrentUser(request).id);

		return {
			largest: insights.largest.map(toLocatedNodeDto),
			stale: insights.stale.map(toLocatedNodeDto),
			unreadable: insights.unreadable.map(toLocatedNodeDto),
			duplicates: insights.duplicates.map((group) => ({ items: group.map(toLocatedNodeDto) })),
			byFolder: [...insights.byFolder],
			totals: insights.totals,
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
		const { q, type, modifiedSince, size, cursor, limit } = request.query;
		const searchInput = {
			ownerId,
			text: q,
			type: type ?? null,
			modifiedSince: modifiedSince === undefined ? null : new Date(modifiedSince),
			size: size ?? null,
			cursor,
			limit,
		};

		const page = await options.searchNodes(searchInput);

		// The person's searches from the pages, not the assistant's; a further page is the same search.
		if (cursor === undefined) {
			options.productEvents.record({ name: 'search_performed', ownerId, scope: 'name', hasResults: page.items.length > 0 });
		}

		return toPageDto(page);
	}
}

function toPhotoDto(entry: PhotoEntry): PhotoDto {
	return { item: toLocatedNodeDto(entry), takenAt: entry.takenAt?.toISOString() ?? null };
}

function toDriveEventDto(entry: ActivityEntry): DriveEvent {
	return { id: entry.sortKey.eventId, event: toNodeEventDto(entry.event), item: toLocatedNodeDto(entry) };
}

function toPageDto(page: LocatedPage): LocatedNodePage {
	return { items: page.items.map(toLocatedNodeDto), nextCursor: page.nextCursor };
}

function toNodeEventDto(event: NodeEvent): NodeEventDto {
	return { kind: event.kind, at: event.at.toISOString(), name: event.name, folder: event.folder, rewoundTo: event.rewoundTo?.toISOString() ?? null };
}
