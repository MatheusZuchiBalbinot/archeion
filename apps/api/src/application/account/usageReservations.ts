import type { UserId } from '@archeion/shared';

export type ItemReservation = {
	readonly ownerId: UserId;
	readonly itemLimit: number;
	readonly quotaBytes: number;
	readonly items: number;
	readonly sizeBytes: number;
};

/**
 * The item slots and bytes of the account, taken before the items exist. Inside the owner's
 * transaction: a failure later on gives them back with the rollback.
 */
export interface UsageReservations {
	// All or none. Throws ItemLimitReachedError, QuotaExceededError or StorageBudgetSpentError, and then
	// takes nothing.
	reserve(reservation: ItemReservation): Promise<void>;
}
