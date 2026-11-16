import type { UserId } from '@archeion/shared';

// One owner whose counters, which every limit is checked against, no longer add up to the rows they
// count. Each pair is what the counter says and what the rows hold.
export type UsageDrift = {
	readonly ownerId: UserId;
	readonly items: CounterPair;
	readonly usedBytes: CounterPair;
	readonly reservedBytes: CounterPair;
};

export type CounterPair = {
	readonly counted: number;
	readonly actual: number;
};

// Recounts every owner's items and bytes from the rows and compares them with the counters.
export interface UsageAudit {
	findDrift(): Promise<ReadonlyArray<UsageDrift>>;
}
