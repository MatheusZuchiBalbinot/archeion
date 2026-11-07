import { MAX_AI_REQUESTS_PER_DAY, MAX_AI_TOKENS_PER_DAY, type UserId } from '@archeion/shared';

import { AiQuotaReachedError, AssistantFailedError, AssistantUnavailableError } from '../../domain/errors';
import type { FailureLog } from '../shared/failureLog';
import type { AiFailureCode, ProductEvents } from '../shared/productEvents';
import type { AssistantModel, ConversationRequest, ConversationResult, TokenUsage } from './assistantModel';

export type DailyAiLimits = {
	readonly maxRequests: number;
	readonly maxTokens: number;
};

export interface AiUsage {
	// Counts one of the owner's requests today, in the statement that checks both limits: false past
	// either.
	take(ownerId: UserId, limits: DailyAiLimits): Promise<boolean>;
	addTokens(ownerId: UserId, tokens: TokenUsage): Promise<void>;
}

const DAILY_LIMITS: DailyAiLimits = { maxRequests: MAX_AI_REQUESTS_PER_DAY, maxTokens: MAX_AI_TOKENS_PER_DAY };

export type MeteredModel = {
	readonly model: AssistantModel;
	readonly usage: AiUsage;
	readonly productEvents: ProductEvents;
	readonly failureLog: FailureLog;
};

/**
 * One request to the model on the owner's daily allowance: refused past it, and its tokens kept. A
 * request that fails still counts, since the provider may have charged for it; without a provider
 * nothing was asked, so nothing counts.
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

	const isTaken = await metered.usage.take(ownerId, DAILY_LIMITS);

	if (!isTaken) {
		throw new AiQuotaReachedError('The owner reached what a day allows of the model');
	}

	try {
		const result = await metered.model.converse(request);

		await keepTokens(metered, ownerId, result.tokens);

		return result;
	} catch (error) {
		// The rounds before a provider's failure were charged for: they count too.
		if (error instanceof AssistantFailedError && error.spentTokens !== null) {
			await keepTokens(metered, ownerId, error.spentTokens);
		}

		throw error;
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

	return error instanceof AiQuotaReachedError ? 'ai_quota_reached' : null;
}
