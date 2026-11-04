import { MAX_AI_REQUESTS_PER_DAY, type UserId } from '@archeion/shared';

import { AiQuotaReachedError, AssistantUnavailableError } from '../../domain/errors';
import type { AssistantModel, ConversationRequest, ConversationResult, TokenUsage } from './assistantModel';

export interface AiUsage {
	// Counts one of the owner's requests today, in the statement that checks the limit: false past it.
	take(ownerId: UserId, maxPerDay: number): Promise<boolean>;
	addTokens(ownerId: UserId, tokens: TokenUsage): Promise<void>;
}

export type MeteredModel = {
	readonly model: AssistantModel;
	readonly usage: AiUsage;
};

/**
 * One request to the model on the owner's daily allowance: refused past it, and its tokens kept. A
 * request that fails still counts, since the provider may have charged for it; without a provider
 * nothing was asked, so nothing counts.
 */
export async function converseFor(metered: MeteredModel, ownerId: UserId, request: ConversationRequest): Promise<ConversationResult> {
	if (!metered.model.isAvailable) {
		throw new AssistantUnavailableError('No model is configured');
	}

	if (!(await metered.usage.take(ownerId, MAX_AI_REQUESTS_PER_DAY))) {
		throw new AiQuotaReachedError('The owner reached the daily requests to the model');
	}

	const result = await metered.model.converse(request);

	await metered.usage.addTokens(ownerId, result.tokens);

	return result;
}
