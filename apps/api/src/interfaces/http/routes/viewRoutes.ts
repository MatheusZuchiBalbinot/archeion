import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { z } from 'zod';

import {
	API_PATHS,
	itemTypeCountsSchema,
	locatedNodePageSchema,
	pageQuerySchema,
	photoPageSchema,
	sharedSummarySchema,
	storageInsightsSchema,
	viewQuerySchema,
	type ItemTypeCounts,
	type LocatedNodePage,
	type PhotoDto,
	type PhotoPage,
	type SharedSummary,
	type StorageInsights,
} from '@archeion/shared';

import type { CountViewTypes } from '../../../application/views/countViewTypes';
import type { TypedView } from '../../../application/views/driveViews';
import type { GetStorageInsights } from '../../../application/views/getStorageInsights';
import type { ListPhotos, SignedPhoto } from '../../../application/views/listPhotos';
import type { ListRecent } from '../../../application/views/listRecent';
import type { ListShared } from '../../../application/views/listShared';
import type { ListStarred } from '../../../application/views/listStarred';
import type { SummarizeShared } from '../../../application/views/summarizeShared';
import { TYPED_VIEW } from '../../../constants/archeion';
import { toLocatedNodeDto } from '../nodeDto';
import { RATE_LIMITS } from '../rateLimits';
import { getCurrentUser } from '../session';
import { toPageDto } from './pageDto';

export type ViewRoutesOptions = {
	readonly listStarred: ListStarred;
	readonly listRecent: ListRecent;
	readonly listShared: ListShared;
	readonly countViewTypes: CountViewTypes;
	readonly summarizeShared: SummarizeShared;
	readonly listPhotos: ListPhotos;
	readonly getStorageInsights: GetStorageInsights;
};

type PageRoute = { Querystring: z.output<typeof pageQuerySchema> };
type ViewRoute = { Querystring: z.output<typeof viewQuerySchema> };

/**
 * Favorites, recent files, shared files, photos and where the space goes: views of the signed-in
 * person's drive across folders, all of them reads. Registered inside a session scope.
 */
export async function viewRoutes(app: FastifyInstance, options: ViewRoutesOptions): Promise<void> {
	const viewSchema = { querystring: viewQuerySchema, response: { 200: locatedNodePageSchema } };
	const typesSchema = { response: { 200: itemTypeCountsSchema } };
	const photosSchema = { querystring: pageQuerySchema, response: { 200: photoPageSchema } };
	const storageSchema = { response: { 200: storageInsightsSchema } };
	const storageConfig = { rateLimit: RATE_LIMITS.storageInsights, isDriveWide: true };

	app.get<ViewRoute>(API_PATHS.starred, { schema: viewSchema }, (request) => handlePage(request, options.listStarred));
	app.get<ViewRoute>(API_PATHS.recent, { schema: viewSchema }, (request) => handlePage(request, options.listRecent));
	app.get<ViewRoute>(API_PATHS.shared, { schema: viewSchema }, (request) => handlePage(request, options.listShared));
	app.get(API_PATHS.starredTypes, { schema: typesSchema }, (request) => handleTypes(request, TYPED_VIEW.starred));
	app.get(API_PATHS.recentTypes, { schema: typesSchema }, (request) => handleTypes(request, TYPED_VIEW.recent));
	app.get(API_PATHS.sharedTypes, { schema: typesSchema }, (request) => handleTypes(request, TYPED_VIEW.shared));
	app.get(API_PATHS.sharedSummary, { schema: { response: { 200: sharedSummarySchema } } }, handleSharedSummary);
	app.get<PageRoute>(API_PATHS.photos, { schema: photosSchema }, handlePhotos);
	app.get(API_PATHS.storageInsights, { schema: storageSchema, config: storageConfig }, handleStorage);

	async function handlePage(request: FastifyRequest<ViewRoute>, listPage: ListStarred | ListRecent | ListShared): Promise<LocatedNodePage> {
		const { id: ownerId } = getCurrentUser(request);
		const { type, cursor, limit } = request.query;

		return toPageDto(await listPage({ ownerId, type: type ?? null, cursor, limit }));
	}

	async function handleTypes(request: FastifyRequest, view: TypedView): Promise<ItemTypeCounts> {
		return { counts: await options.countViewTypes(getCurrentUser(request).id, view) };
	}

	async function handleSharedSummary(request: FastifyRequest): Promise<SharedSummary> {
		return options.summarizeShared(getCurrentUser(request).id);
	}

	async function handlePhotos(request: FastifyRequest<PageRoute>): Promise<PhotoPage> {
		const { id: ownerId } = getCurrentUser(request);
		const { cursor, limit } = request.query;
		const page = await options.listPhotos({ ownerId, cursor, limit });

		return { items: page.items.map(toPhotoDto), nextCursor: page.nextCursor };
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
}

function toPhotoDto(entry: SignedPhoto): PhotoDto {
	const image = entry.image === null ? null : { url: entry.image.url, expiresAt: entry.image.expiresAt.toISOString() };

	return { item: toLocatedNodeDto(entry), takenAt: entry.takenAt?.toISOString() ?? null, image };
}
