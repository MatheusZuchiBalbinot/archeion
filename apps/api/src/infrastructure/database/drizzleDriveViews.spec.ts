import { drizzle } from 'drizzle-orm/node-postgres';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { SEARCH_SCOPE, type UserId } from '@archeion/shared';

import type { DriveViews } from '../../application/views/driveViews';
import { createApiActions } from '../../test/apiActions';
import { buildTestApp, type TestApp } from '../../test/buildTestApp';
import { createDriveViews } from './drizzleDriveViews';
import { toUserId } from './rowMapping';
import * as schema from './schema';

type CapturedQuery = { readonly sql: string; readonly params: ReadonlyArray<unknown> };

type PlanNode = {
	readonly 'Node Type': string;
	readonly Alias?: string;
	readonly Plans?: ReadonlyArray<PlanNode>;
};

const planNodeSchema: z.ZodType<PlanNode> = z.lazy(() =>
	z.object({ 'Node Type': z.string(), Alias: z.string().optional(), Plans: z.array(planNodeSchema).optional() }),
);
const explainRowSchema = z.object({ 'QUERY PLAN': z.tuple([z.object({ Plan: planNodeSchema })]) });

const PAGE_SIZE = 51;
const EVERYWHERE = { kind: SEARCH_SCOPE.everywhere } as const;

// Every plan node under `node` that reads the folder an item sits in.
function readsLocation(node: PlanNode): boolean {
	return node.Alias === 'location' || (node.Plans ?? []).some(readsLocation);
}

// How many cuts of the page take an input that already holds each row's folder.
function countLimitsAfterLocation(node: PlanNode): number {
	const below = (node.Plans ?? []).reduce((total, child) => total + countLimitsAfterLocation(child), 0);
	const isLateLimit = node['Node Type'] === 'Limit' && readsLocation(node);

	return isLateLimit ? below + 1 : below;
}

describe('the drive views across folders', () => {
	let testApp: TestApp;
	let ownerId: UserId;
	let views: DriveViews;
	let lastQuery: CapturedQuery | null;

	beforeEach(async () => {
		testApp = await buildTestApp();
		ownerId = toUserId((await createApiActions(testApp).signInPerson('ana@example.com')).id);
		lastQuery = null;
		views = createDriveViews(drizzle(testApp.database.pool, { schema, logger: { logQuery: captureQuery } }));
	});

	afterEach(async () => {
		await testApp.close();
	});

	function captureQuery(sql: string, params: unknown[]): void {
		lastQuery = { sql, params };
	}

	async function planOfLastQuery(): Promise<PlanNode> {
		if (lastQuery === null) {
			throw new Error('No query ran');
		}

		const result = await testApp.database.pool.query({
			text: `explain (format json) ${lastQuery.sql}`,
			values: [...lastQuery.params],
		});

		return explainRowSchema.parse(result.rows[0])['QUERY PLAN'][0].Plan;
	}

	// Joined before the cut, the folder is read for every match of the owner (thousands at the item
	// limit), and the planner reads the whole table to build the join.
	it.each<[string, (views: DriveViews, ownerId: UserId) => Promise<unknown>]>([
		[
			'search by name',
			(driveViews, owner) =>
				driveViews.search({
					ownerId: owner,
					after: null,
					limit: PAGE_SIZE,
					text: 'relat',
					scope: EVERYWHERE,
					type: null,
					modifiedSince: null,
					size: null,
				}),
		],
		['names close to the search', (driveViews, owner) => driveViews.searchSimilarNames(owner, 'relatoro', PAGE_SIZE)],
		['photos', (driveViews, owner) => driveViews.listPhotos({ ownerId: owner, after: null, limit: PAGE_SIZE })],
		[
			'search inside files',
			(driveViews, owner) =>
				driveViews.searchContent({
					ownerId: owner,
					text: 'relat',
					scope: EVERYWHERE,
					limit: PAGE_SIZE,
					type: null,
					modifiedSince: null,
					size: null,
				}),
		],
	])('cuts the page of %s before reading where each item sits', async (_name, readView) => {
		await readView(views, ownerId);

		expect(countLimitsAfterLocation(await planOfLastQuery())).toBe(0);
	});

	// A global index hands the search every name of every owner with the letters (23 thousand for
	// "relat" at 294 thousand rows), only to drop all but the owner's.
	it('finds names by letter triples among the owner’s items only', async () => {
		const result = await testApp.database.pool.query<{ indexdef: string }>(
			`select indexdef from pg_indexes where tablename = 'nodes' and indexdef like '%gin_trgm_ops%'`,
		);

		expect(result.rows.map((row) => row.indexdef)).toEqual([
			expect.stringContaining('USING gin (owner_id, search_key gin_trgm_ops)'),
		]);
	});
});
