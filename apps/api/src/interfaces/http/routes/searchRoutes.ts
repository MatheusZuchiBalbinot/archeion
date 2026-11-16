import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { z } from 'zod';

import {
	API_PATHS,
	contentSearchQuerySchema,
	contentSearchResultSchema,
	locatedNodePageSchema,
	SEARCH_SCOPE,
	searchQuerySchema,
	similarNamesQuerySchema,
	similarNamesSchema,
	type ContentSearchResult,
	type LocatedNodePage,
	type NodeId,
	type SearchScope,
	type SimilarNames,
} from '@archeion/shared';

import type { SearchArea } from '../../../application/views/driveViews';
import type { SearchDrive } from '../../../application/views/searchDrive';
import type { SearchDriveContents } from '../../../application/views/searchDriveContents';
import type { SearchSimilarNames } from '../../../application/views/searchSimilarNames';
import { toLocatedNodeDto } from '../nodeDto';
import { RATE_LIMITS } from '../rateLimits';
import { getCurrentUser } from '../session';
import { toPageDto } from './pageDto';

export type SearchRoutesOptions = {
	readonly searchDrive: SearchDrive;
	readonly searchDriveContents: SearchDriveContents;
	readonly searchSimilarNames: SearchSimilarNames;
};

// The best text matches only: the search page shows them beside the name matches.
const CONTENT_SEARCH_LIMIT = 20;

type SearchRoute = { Querystring: z.output<typeof searchQuerySchema> };
type ContentSearchRoute = { Querystring: z.output<typeof contentSearchQuerySchema> };
type SimilarNamesRoute = { Querystring: z.output<typeof similarNamesQuerySchema> };

/**
 * The search page: by name with its filters, inside the files' text, and the names close to what was
 * typed. Registered inside a session scope.
 */
export async function searchRoutes(app: FastifyInstance, options: SearchRoutesOptions): Promise<void> {
	const searchSchema = { querystring: searchQuerySchema, response: { 200: locatedNodePageSchema } };
	const contentSchema = { querystring: contentSearchQuerySchema, response: { 200: contentSearchResultSchema } };
	const similarSchema = { querystring: similarNamesQuerySchema, response: { 200: similarNamesSchema } };
	const contentConfig = { rateLimit: RATE_LIMITS.contentSearch, isDriveWide: true };
	const similarConfig = { rateLimit: RATE_LIMITS.similarSearch, isDriveWide: true };

	app.get<SearchRoute>(API_PATHS.search, { schema: searchSchema }, handleSearch);
	app.get<ContentSearchRoute>(API_PATHS.searchContent, { schema: contentSchema, config: contentConfig }, handleContentSearch);
	app.get<SimilarNamesRoute>(API_PATHS.searchSimilar, { schema: similarSchema, config: similarConfig }, handleSimilarNames);

	async function handleSearch(request: FastifyRequest<SearchRoute>): Promise<LocatedNodePage> {
		const { id: ownerId } = getCurrentUser(request);
		const { q, type, modifiedSince, size, cursor, limit, scope, folderId } = request.query;
		const searchInput = {
			ownerId,
			text: q,
			scope: areaOf(scope, folderId),
			type: type ?? null,
			modifiedSince: modifiedSince === undefined ? null : new Date(modifiedSince),
			size: size ?? null,
			cursor,
			limit,
		};

		return toPageDto(await options.searchDrive(searchInput));
	}

	async function handleContentSearch(request: FastifyRequest<ContentSearchRoute>): Promise<ContentSearchResult> {
		const { id: ownerId } = getCurrentUser(request);
		const { q, type, modifiedSince, size, scope, folderId } = request.query;
		const query = {
			ownerId,
			text: q,
			scope: areaOf(scope, folderId),
			type: type ?? null,
			modifiedSince: modifiedSince === undefined ? null : new Date(modifiedSince),
			size: size ?? null,
			limit: CONTENT_SEARCH_LIMIT,
		};
		const matches = await options.searchDriveContents(query);

		return { items: matches.map((match) => ({ item: toLocatedNodeDto(match), snippet: [...match.snippet] })) };
	}

	async function handleSimilarNames(request: FastifyRequest<SimilarNamesRoute>): Promise<SimilarNames> {
		const { id: ownerId } = getCurrentUser(request);
		const entries = await options.searchSimilarNames({ ownerId, text: request.query.q });

		return { items: entries.map(toLocatedNodeDto) };
	}
}

// The schema already refused a folder search without its folder. Someone else's folder finds
// nothing: the subtree is read from the owner's items only.
function areaOf(scope: SearchScope | undefined, folderId: NodeId | undefined): SearchArea {
	if (scope === SEARCH_SCOPE.folder && folderId !== undefined) {
		return { kind: SEARCH_SCOPE.folder, folderId };
	}

	const isViewScope = scope === SEARCH_SCOPE.shared || scope === SEARCH_SCOPE.starred;

	if (isViewScope) {
		return { kind: scope };
	}

	return { kind: SEARCH_SCOPE.everywhere };
}
