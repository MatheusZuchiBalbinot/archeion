import { and, eq, sql } from 'drizzle-orm';

import type { UserId } from '@archeion/shared';

import type { AiAllowance, AiTake, AiUsage, DailyAiLimits } from '../../application/ai/aiUsage';
import type { TokenUsage } from '../../application/ai/assistantModel';
import { STATUS } from '../../constants/archeion';
import { ownedBy } from './access';
import type { Database, Executor } from './database';
import { aiDailyTotals, aiUsage } from './schema';

// The day in UTC, whatever time zone the database session is in: `current_date` follows the session's,
// and a server set to another zone would cut the day elsewhere. Whoever reads the day's count uses it too.
export const utcToday = sql`(now() at time zone 'utc')::date`;

// Thrown inside the transaction only to undo the owner's count; never leaves this file.
class BudgetSpent extends Error {}

export function createAiUsage(database: Database): AiUsage {
	return { take, addTokens };

	// The owner's row first, then everyone's, always in that order, in one transaction: each count is
	// the statement that checks its limits, so two requests at once cannot pass them together, and a
	// request the budget refuses leaves the owner's day as it was.
	async function take(ownerId: UserId, allowance: AiAllowance): Promise<AiTake> {
		try {
			return await database.transaction(async (transaction) => {
				const isOwnerTaken = await takeOwnerRequest(transaction, ownerId, allowance.owner);

				if (!isOwnerTaken) {
					return STATUS.limitReached;
				}

				const isEveryoneTaken = await takeEveryoneRequest(transaction, allowance.everyone);

				if (!isEveryoneTaken) {
					throw new BudgetSpent();
				}

				return STATUS.taken;
			});
		} catch (error) {
			if (error instanceof BudgetSpent) {
				return STATUS.budgetSpent;
			}

			throw error;
		}
	}

	async function addTokens(ownerId: UserId, tokens: TokenUsage): Promise<void> {
		const counters = {
			inputTokens: sql`${aiUsage.inputTokens} + ${tokens.inputTokens}`,
			outputTokens: sql`${aiUsage.outputTokens} + ${tokens.outputTokens}`,
		};

		const everyoneCounters = {
			inputTokens: sql`${aiDailyTotals.inputTokens} + ${tokens.inputTokens}`,
			outputTokens: sql`${aiDailyTotals.outputTokens} + ${tokens.outputTokens}`,
		};

		await database
			.update(aiUsage)
			.set(counters)
			.where(and(ownedBy(ownerId, aiUsage.ownerId), eq(aiUsage.day, sql`${utcToday}`)));
		await database
			.update(aiDailyTotals)
			.set(everyoneCounters)
			.where(eq(aiDailyTotals.day, sql`${utcToday}`));
	}
}

// The first request of the day makes the row; the next ones count only below both limits.
async function takeOwnerRequest(executor: Executor, ownerId: UserId, limits: DailyAiLimits): Promise<boolean> {
	const taken = await executor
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

async function takeEveryoneRequest(executor: Executor, limits: DailyAiLimits): Promise<boolean> {
	const taken = await executor
		.insert(aiDailyTotals)
		.values({ day: sql`${utcToday}`, requests: 1 })
		.onConflictDoUpdate({
			target: aiDailyTotals.day,
			set: { requests: sql`${aiDailyTotals.requests} + 1` },
			setWhere: sql`${aiDailyTotals.requests} < ${limits.maxRequests} and ${aiDailyTotals.inputTokens} + ${aiDailyTotals.outputTokens} < ${limits.maxTokens}`,
		})
		.returning({ requests: aiDailyTotals.requests });

	return taken.length > 0;
}
