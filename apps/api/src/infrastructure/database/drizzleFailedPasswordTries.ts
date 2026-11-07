import { and, eq, inArray, lt, sql, type SQL } from 'drizzle-orm';

import type { FailedTriesPurge } from '../../application/activity/purgeOldEvents';
import type { Database } from './database';
import { failedPasswordTries } from './schema';

export type FailedPasswordTries = FailedTriesPurge & {
	count(keyHash: string, windowSeconds: number): Promise<number>;
	add(keyHash: string, windowSeconds: number): Promise<void>;
};

/**
 * The count of wrong link passwords, shared by every API instance through the database. Windows are
 * fixed and aligned to the epoch, so all instances agree on which one a try falls in.
 */
export function createFailedPasswordTries(database: Database): FailedPasswordTries {
	return { count, add, deleteOlderThan };

	async function count(keyHash: string, windowSeconds: number): Promise<number> {
		const isCurrentWindow = and(eq(failedPasswordTries.keyHash, keyHash), eq(failedPasswordTries.windowStart, windowStartOf(windowSeconds)));
		const [row] = await database.select({ tries: failedPasswordTries.tries }).from(failedPasswordTries).where(isCurrentWindow);

		return row?.tries ?? 0;
	}

	// One statement, so tries counted at once from several instances all land.
	async function add(keyHash: string, windowSeconds: number): Promise<void> {
		const firstTry = { keyHash, windowStart: windowStartOf(windowSeconds), tries: 1 };
		const target = [failedPasswordTries.keyHash, failedPasswordTries.windowStart];

		await database
			.insert(failedPasswordTries)
			.values(firstTry)
			.onConflictDoUpdate({ target, set: { tries: sql`${failedPasswordTries.tries} + 1` } });
	}

	async function deleteOlderThan(before: Date, limit: number): Promise<number> {
		const batch = database
			.select({ keyHash: failedPasswordTries.keyHash })
			.from(failedPasswordTries)
			.where(lt(failedPasswordTries.windowStart, before))
			.limit(limit);
		const deleted = await database
			.delete(failedPasswordTries)
			.where(and(lt(failedPasswordTries.windowStart, before), inArray(failedPasswordTries.keyHash, batch)))
			.returning({ keyHash: failedPasswordTries.keyHash });

		return deleted.length;
	}
}

// The start of the window `now()` falls in, the same for every instance.
function windowStartOf(windowSeconds: number): SQL {
	return sql`to_timestamp(floor(extract(epoch from now()) / ${windowSeconds}::int) * ${windowSeconds}::int)`;
}
