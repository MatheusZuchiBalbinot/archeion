import type { ErrorCode } from '@archeion/shared';

// What every request to the model can fail on alike, whatever it asked for.
export type AiFailureKey = 'assistant.errors.unavailable' | 'assistant.errors.rateLimited' | 'assistant.errors.quotaReached';

const AI_FAILURE_KEYS: ReadonlyMap<string, AiFailureKey> = new Map<ErrorCode, AiFailureKey>([
	['assistant_unavailable', 'assistant.errors.unavailable'],
	['rate_limited', 'assistant.errors.rateLimited'],
	['ai_quota_reached', 'assistant.errors.quotaReached'],
]);

/**
 * The message for a failure any request to the model can have, or null for one that belongs to
 * the request itself (or to the network).
 */
export function aiFailureKeyOf(error: string): AiFailureKey | null {
	return AI_FAILURE_KEYS.get(error) ?? null;
}
