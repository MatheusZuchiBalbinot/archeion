import { MAX_AI_REQUESTS_PER_DAY, MAX_AI_TOKENS_PER_DAY, type UserId } from '@archeion/shared';

import { AI_BUDGET_PER_DAY, CONVERSATION_ENDING, STATUS } from '../../constants/archeion';
import { AiQuotaReachedError, AssistantDeclinedError, AssistantFailedError, AssistantUnavailableError } from '../../domain/errors';
import { assertUnreachable } from '../../lib/assertUnreachable';
import type { FailureLog } from '../shared/failureLog';
import type { AiFailureCode, ProductEvents } from '../shared/productEvents';
import type { AssistantModel, ConversationRequest, ConversationResult, TokenUsage } from './assistantModel';

export type DailyAiLimits = {
	readonly maxRequests: number;
	readonly maxTokens: number;
};

// The owner's limits for a day, and the service's budget for everyone together.
export type AiAllowance = {
	readonly owner: DailyAiLimits;
	readonly everyone: DailyAiLimits;
};

// A request taken counts on the owner's day and on everyone's; one refused counts on neither.
export type AiTake = typeof STATUS.taken | typeof STATUS.limitReached | typeof STATUS.budgetSpent;

export interface AiUsage {
	// Counts one of the owner's requests today, in the statements that check the limits, which
	// either all count it or none does.
	take(ownerId: UserId, allowance: AiAllowance): Promise<AiTake>;
	addTokens(ownerId: UserId, tokens: TokenUsage): Promise<void>;
}

const ALLOWANCE: AiAllowance = {
	owner: { maxRequests: MAX_AI_REQUESTS_PER_DAY, maxTokens: MAX_AI_TOKENS_PER_DAY },
	everyone: AI_BUDGET_PER_DAY,
};

export type MeteredModel = {
	readonly model: AssistantModel;
	readonly usage: AiUsage;
	readonly productEvents: ProductEvents;
	readonly failureLog: FailureLog;
};

/**
 * One request to the model on the owner's daily allowance: refused past it, and its tokens kept. A
 * request that fails still counts, since the provider may have charged for it; without a provider
 * nothing was asked, so nothing counts. Past the service's budget for the day the assistant is off
 * for everyone, as if there were no model, and the log says so for an alarm to pick up.
 */
export async function converseFor(metered: MeteredModel, ownerId: UserId, request: ConversationRequest): Promise<ConversationResult> {
	try {
		return await converseOnAllowance(metered, ownerId, request);
	} catch (error) {
		const code = aiFailureCodeOf(error);

		if (code !== null) {
			metered.productEvents.record({ name: 'ai_request_failed', ownerId, code });
		}

		throw error;
	}
}

async function converseOnAllowance(metered: MeteredModel, ownerId: UserId, request: ConversationRequest): Promise<ConversationResult> {
	if (!metered.model.isAvailable) {
		throw new AssistantUnavailableError('No model is configured');
	}

	const taken = await metered.usage.take(ownerId, ALLOWANCE);

	if (taken === STATUS.budgetSpent) {
		metered.failureLog.warn({ ownerId }, 'the model budget of the day is spent: the assistant is off for everyone');

		throw new AssistantUnavailableError('The service spent what a day allows of the model');
	}

	if (taken === STATUS.limitReached) {
		throw new AiQuotaReachedError('The owner reached what a day allows of the model');
	}

	try {
		const result = await metered.model.converse(request);

		await keepTokens(metered, ownerId, result.tokens);

		return answeredOrThrow(result);
	} catch (error) {
		// The rounds before a provider's failure were charged for: they count too.
		if (error instanceof AssistantFailedError && error.spentTokens !== null) {
			await keepTokens(metered, ownerId, error.spentTokens);
		}

		throw error;
	}
}

// Only an answer goes on: a decline is told apart, and an answer cut off at its length is never
// passed off as a whole one (a summary that stops mid-sentence, fields missing their end). Either was
// paid for, and was counted already.
function answeredOrThrow(result: ConversationResult): ConversationResult {
	switch (result.ending) {
		case CONVERSATION_ENDING.answered:
			return result;
		case CONVERSATION_ENDING.declined:
			throw new AssistantDeclinedError('The model declined the request');
		case CONVERSATION_ENDING.cutOff:
			throw new AssistantFailedError('The answer was cut off at its length');
		default:
			return assertUnreachable(result.ending);
	}
}

// Best effort: the answer is already paid for, and failing it over the count would only lose it.
async function keepTokens(metered: MeteredModel, ownerId: UserId, tokens: TokenUsage): Promise<void> {
	try {
		await metered.usage.addTokens(ownerId, tokens);
	} catch (error) {
		// Only the day's token count runs short; the request itself was counted before the call.
		metered.failureLog.warn({ err: error, ownerId }, 'could not add the tokens of a model request to the day');
	}
}

function aiFailureCodeOf(error: unknown): AiFailureCode | null {
	if (error instanceof AssistantUnavailableError) {
		return 'assistant_unavailable';
	}

	if (error instanceof AssistantFailedError) {
		return 'assistant_failed';
	}

	if (error instanceof AssistantDeclinedError) {
		return 'assistant_declined';
	}

	return error instanceof AiQuotaReachedError ? 'ai_quota_reached' : null;
}
