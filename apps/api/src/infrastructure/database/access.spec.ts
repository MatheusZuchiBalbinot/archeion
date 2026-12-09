import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const DATABASE_DIR = import.meta.dirname;
// Where the rules live, and the schema that names the columns.
const RULE_FILES = new Set(['access.ts', 'schema.ts']);
// A row of any table filtered by whose it is, and the trash rule written by hand, in Drizzle or in raw SQL.
const SCATTERED_RULE =
	/eq\(\w+\.(?:ownerId|userId|actorId)\b|\bowner_id\s*=|deleted_at is (?:not )?null|is(?:Not)?Null\(\w+\.deletedAt\)/;

// Every level down: an adapter moved into a subfolder stays under the rule.
function scatteredRules(): ReadonlyArray<string> {
	return readdirSync(DATABASE_DIR, { recursive: true, encoding: 'utf8' })
		.filter((name) => name.endsWith('.ts') && !name.endsWith('.spec.ts') && !RULE_FILES.has(name))
		.flatMap((name) =>
			readFileSync(join(DATABASE_DIR, name), 'utf8')
				.split('\n')
				.flatMap((line, index) => (SCATTERED_RULE.test(line) ? [`${name}:${String(index + 1)}: ${line.trim()}`] : [])),
		);
}

describe('who reaches an item', () => {
	// Sharing with other people will change who reaches an item: in one place, not in every query.
	it('is decided only in access.ts, as is what counts as out of the trash', () => {
		expect(scatteredRules()).toEqual([]);
	});
});
