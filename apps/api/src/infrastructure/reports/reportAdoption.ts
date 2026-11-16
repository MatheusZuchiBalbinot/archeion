import pg from 'pg';
import { z } from 'zod';

// How many owners used each feature at least once, and the AI requests per day: what decides
// whether a feature earns its upkeep, from the tables alone, with no tracking added. Live accounts
// only; a deleted one has nothing left to count.
const FEATURE_OWNERS = `
	select 'collections' as feature, count(distinct owner_id)::int as owners from collections
	union all select 'rules', count(distinct owner_id)::int from upload_rules
	union all select 'notes', count(distinct owner_id)::int from node_notes
	union all select 'document_fields', count(distinct owner_id)::int from file_fields
	union all select 'share_links', count(distinct owner_id)::int from share_links
	union all select 'album_links', count(distinct owner_id)::int from album_links
	union all select 'upload_links', count(distinct owner_id)::int from upload_links
	union all select 'folder_links', count(distinct owner_id)::int from folder_links
	union all select 'versions', count(distinct owner_id)::int from file_versions
	union all select 'stars', count(distinct owner_id)::int from nodes where starred_at is not null
	union all select 'rewind', count(distinct owner_id)::int from node_events where kind = 'rewound'
	union all select 'accounts', count(*)::int from users where deleted_at is null
`;
const AI_REQUESTS_BY_DAY = `
	select to_char(day, 'YYYY-MM-DD') as day, sum(requests)::int as requests,
		sum(input_tokens)::bigint as input_tokens, sum(output_tokens)::bigint as output_tokens
	from ai_usage group by day order by day desc limit 30
`;

const envSchema = z.object({ DATABASE_URL: z.url() });

// `pnpm adoption:report`, with the API's own role: it only reads. A pool of its own, without the
// requests' statement timeout: counting every table may take longer than a request is allowed.
async function report(): Promise<void> {
	const pool = new pg.Pool({ connectionString: envSchema.parse(process.env).DATABASE_URL, max: 1 });

	try {
		console.table((await pool.query(FEATURE_OWNERS)).rows);
		console.table((await pool.query(AI_REQUESTS_BY_DAY)).rows);
	} finally {
		await pool.end();
	}
}

try {
	await report();
} catch (error) {
	process.stderr.write(`The report failed: ${String(error)}\n`);
	process.exitCode = 1;
}
