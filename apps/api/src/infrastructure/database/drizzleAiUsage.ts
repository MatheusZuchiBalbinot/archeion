import { and, eq, sql } from 'drizzle-orm';

import type { UserId } from '@archeion/shared';

import type { AiUsage, DailyAiLimits } from '../../application/ai/aiUsage';
import type { TokenUsage } from '../../application/ai/assistantModel';
import { ownedBy } from './access';
import type { Database } from './database';
import { aiUsage } from './schema';

// The day in UTC, whatever time zone the database session is in: `current_date` follows the session's,
// and a server set to another zone would cut the day elsewhere. Whoever reads the day's count uses it too.
export const utcToday = sql`(now() at time zone 'utc')::date`;

export function createAiUsage(database: Database): AiUsage {
	return { take, addTokens };

	// One statement: the first request of the day makes the row, the next ones count only below both
	// limits, so two requests at once cannot pass them together.
	async function take(ownerId: UserId, limits: DailyAiLimits): Promise<boolean> {
		const taken = await database
			.insert(aiUsage)
			.values({ ownerId, day: sql`${utcToday}`, requests: 1 })
			.onConflictDoUpdate({
				target: [aiUsage.ownerId, aiUsage.day],
				set: { requests: sql`${aiUsage.requests} + 1` },
				setWhere: sql`${aiUsage.requests} < ${limits.maxRequests} and ${aiUsage.inputTokens} + ${aiUsage.outputTokens} < ${limits.maxTokens}`,
			})
			.returning({ requests: aiUsage.requests });

		return taken.length > 0;
	}

	async function addTokens(ownerId: UserId, tokens: TokenUsage): Promise<void> {
		const counters = {
			inputTokens: sql`${aiUsage.inputTokens} + ${tokens.inputTokens}`,
			outputTokens: sql`${aiUsage.outputTokens} + ${tokens.outputTokens}`,
		};

		await database
			.update(aiUsage)
			.set(counters)
			.where(and(ownedBy(ownerId, aiUsage.ownerId), eq(aiUsage.day, sql`${utcToday}`)));
	}
}
