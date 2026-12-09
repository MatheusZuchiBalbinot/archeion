import { and, eq, inArray, lt, sql, type SQL } from 'drizzle-orm';

import type { FailedTriesPurge } from '../../application/activity/purgeOldEvents';
import type { Database } from './database';
import { failedPasswordTries } from './schema';

export type FailedPasswordTries = FailedTriesPurge & {
	count(keyHash: string, windowSeconds: number): Promise<number>;
	add(keyHash: string, windowSeconds: number): Promise<number>;
	takeBack(keyHash: string, windowSeconds: number): Promise<void>;
	clear(keyHash: string): Promise<void>;
};

/**
 * Counts by key in fixed windows, shared by every API instance through the database: wrong passwords
 * of links and accounts, and the emails sent to an address. Windows are aligned to the epoch, so all
 * instances agree on which one a try falls in.
 */
export function createFailedPasswordTries(database: Database): FailedPasswordTries {
	return { count, add, takeBack, clear, deleteOlderThan };

	async function count(keyHash: string, windowSeconds: number): Promise<number> {
		const isCurrentWindow = and(
			eq(failedPasswordTries.keyHash, keyHash),
			eq(failedPasswordTries.windowStart, windowStartOf(windowSeconds)),
		);
		const [row] = await database
			.select({ tries: failedPasswordTries.tries })
			.from(failedPasswordTries)
			.where(isCurrentWindow);

		return row?.tries ?? 0;
	}

	// One statement, so tries counted at once from several instances all land, each with the count
	// it made.
	async function add(keyHash: string, windowSeconds: number): Promise<number> {
		const firstTry = { keyHash, windowStart: windowStartOf(windowSeconds), tries: 1 };
		const target = [failedPasswordTries.keyHash, failedPasswordTries.windowStart];
		const [row] = await database
			.insert(failedPasswordTries)
			.values(firstTry)
			.onConflictDoUpdate({ target, set: { tries: sql`${failedPasswordTries.tries} + 1` } })
			.returning({ tries: failedPasswordTries.tries });

		return row?.tries ?? 1;
	}

	async function takeBack(keyHash: string, windowSeconds: number): Promise<void> {
		const isCounted = and(
			eq(failedPasswordTries.keyHash, keyHash),
			eq(failedPasswordTries.windowStart, windowStartOf(windowSeconds)),
		);

		await database
			.update(failedPasswordTries)
			.set({ tries: sql`greatest(${failedPasswordTries.tries} - 1, 0)` })
			.where(isCounted);
	}

	async function clear(keyHash: string): Promise<void> {
		await database.delete(failedPasswordTries).where(eq(failedPasswordTries.keyHash, keyHash));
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
