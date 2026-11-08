import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { z } from 'zod';

import {
	API_PATHS,
	locatedNodePageSchema,
	pageQuerySchema,
	photoPageSchema,
	sharedSummarySchema,
	storageInsightsSchema,
	type LocatedNodePage,
	type PhotoDto,
	type PhotoPage,
	type SharedSummary,
	type StorageInsights,
} from '@archeion/shared';

import type { GetStorageInsights } from '../../../application/views/getStorageInsights';
import type { ListPhotos, SignedPhoto } from '../../../application/views/listPhotos';
import type { ListRecent } from '../../../application/views/listRecent';
import type { ListShared } from '../../../application/views/listShared';
import type { ListStarred } from '../../../application/views/listStarred';
import type { SummarizeShared } from '../../../application/views/summarizeShared';
import { toLocatedNodeDto } from '../nodeDto';
import { RATE_LIMITS } from '../rateLimits';
import { getCurrentUser } from '../session';
import { toPageDto } from './pageDto';

export type ViewRoutesOptions = {
	readonly listStarred: ListStarred;
	readonly listRecent: ListRecent;
	readonly listShared: ListShared;
	readonly summarizeShared: SummarizeShared;
	readonly listPhotos: ListPhotos;
	readonly getStorageInsights: GetStorageInsights;
};

type PageRoute = { Querystring: z.output<typeof pageQuerySchema> };

/**
 * Favorites, recent files, shared files, photos and where the space goes: views of the signed-in
 * person's drive across folders, all of them reads. Registered inside a session scope.
 */
export async function viewRoutes(app: FastifyInstance, options: ViewRoutesOptions): Promise<void> {
	const pageSchema = { querystring: pageQuerySchema, response: { 200: locatedNodePageSchema } };
	const photosSchema = { querystring: pageQuerySchema, response: { 200: photoPageSchema } };
	const storageSchema = { response: { 200: storageInsightsSchema } };
	const storageConfig = { rateLimit: RATE_LIMITS.storageInsights, isDriveWide: true };

	app.get<PageRoute>(API_PATHS.starred, { schema: pageSchema }, (request) => handlePage(request, options.listStarred));
	app.get<PageRoute>(API_PATHS.recent, { schema: pageSchema }, (request) => handlePage(request, options.listRecent));
	app.get<PageRoute>(API_PATHS.shared, { schema: pageSchema }, (request) => handlePage(request, options.listShared));
	app.get(API_PATHS.sharedSummary, { schema: { response: { 200: sharedSummarySchema } } }, handleSharedSummary);
	app.get<PageRoute>(API_PATHS.photos, { schema: photosSchema }, handlePhotos);
	app.get(API_PATHS.storageInsights, { schema: storageSchema, config: storageConfig }, handleStorage);

	async function handlePage(request: FastifyRequest<PageRoute>, listPage: ListStarred | ListRecent | ListShared): Promise<LocatedNodePage> {
		const { id: ownerId } = getCurrentUser(request);
		const { cursor, limit } = request.query;

		return toPageDto(await listPage({ ownerId, cursor, limit }));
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
