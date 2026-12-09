import type { UserId } from '@archeion/shared';

// Each pair is what the counter says and what the rows hold.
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

export interface UsageAudit {
	findDrift(): Promise<ReadonlyArray<UsageDrift>>;
}
