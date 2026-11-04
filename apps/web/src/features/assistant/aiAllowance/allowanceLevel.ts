export type AllowanceLevel = 'plenty' | 'nearlySpent' | 'spent';

// From here on the day's requests are worth a warning: a few more and the AI stops until tomorrow.
const NEARLY_SPENT_RATIO = 0.8;

export function allowanceLevelOf(used: number, limit: number): AllowanceLevel {
	if (used >= limit) {
		return 'spent';
	}

	return used >= limit * NEARLY_SPENT_RATIO ? 'nearlySpent' : 'plenty';
}
