import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { z } from 'zod';

import {
	API_PATHS,
	contentSearchQuerySchema,
	contentSearchResultSchema,
	locatedNodePageSchema,
	searchQuerySchema,
	similarNamesQuerySchema,
	similarNamesSchema,
	type ContentSearchResult,
	type LocatedNodePage,
	type SimilarNames,
} from '@archeion/shared';

import type { SearchDrive } from '../../../application/views/searchDrive';
import type { SearchDriveContents } from '../../../application/views/searchDriveContents';
import type { SearchSimilarNames } from '../../../application/views/searchSimilarNames';
import { toLocatedNodeDto } from '../nodeDto';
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

	app.get<SearchRoute>(API_PATHS.search, { schema: searchSchema }, handleSearch);
	app.get<ContentSearchRoute>(API_PATHS.searchContent, { schema: contentSchema }, handleContentSearch);
	app.get<SimilarNamesRoute>(API_PATHS.searchSimilar, { schema: similarSchema }, handleSimilarNames);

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

		return toPageDto(await options.searchDrive(searchInput));
	}

	async function handleContentSearch(request: FastifyRequest<ContentSearchRoute>): Promise<ContentSearchResult> {
		const { id: ownerId } = getCurrentUser(request);
		const query = { ownerId, text: request.query.q, scope: { kind: 'everywhere' as const }, limit: CONTENT_SEARCH_LIMIT };
		const matches = await options.searchDriveContents(query);

		return { items: matches.map((match) => ({ item: toLocatedNodeDto(match), snippet: [...match.snippet] })) };
	}

	async function handleSimilarNames(request: FastifyRequest<SimilarNamesRoute>): Promise<SimilarNames> {
		const { id: ownerId } = getCurrentUser(request);
		const entries = await options.searchSimilarNames({ ownerId, text: request.query.q });

		return { items: entries.map(toLocatedNodeDto) };
	}
}
