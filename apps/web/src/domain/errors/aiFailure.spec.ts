import { describe, expect, it } from 'vitest';

import { aiFailureKeyOf } from './aiFailure';

describe('aiFailureKeyOf', () => {
	it('names the failures any request to the model shares, and leaves the rest to the request', () => {
		expect(aiFailureKeyOf('ai_quota_reached')).toBe('assistant.errors.quotaReached');
		expect(aiFailureKeyOf('rate_limited')).toBe('assistant.errors.rateLimited');
		expect(aiFailureKeyOf('assistant_unavailable')).toBe('assistant.errors.unavailable');
		expect(aiFailureKeyOf('nothing_to_read')).toBeNull();
	});
});
