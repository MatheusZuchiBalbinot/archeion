import type { UserId } from '@archeion/shared';

import { STATUS } from '../../constants/archeion';
import { ItemLimitReachedError, QuotaExceededError, StorageBudgetSpentError } from '../../domain/errors';
import { assertUnreachable } from '../../lib/assertUnreachable';

export type ItemReservation = {
	readonly ownerId: UserId;
	readonly itemLimit: number;
	readonly quotaBytes: number;
	readonly items: number;
	readonly sizeBytes: number;
};

// Which limit a reservation would pass: the owner's items, the owner's bytes, or the service's bytes.
export type ReservationRefusal = { readonly status: 'limitReached' } | { readonly status: 'quotaExceeded' } | { readonly status: 'budgetSpent' };

export type ReservationOutcome = { readonly status: 'reserved' } | ReservationRefusal;

/**
 * The item slots and bytes of the account, taken before the items exist. Inside the owner's
 * transaction: a failure later on gives them back with the rollback.
 */
export interface UsageReservations {
	// All or none: a refusal takes nothing.
	reserve(reservation: ItemReservation): Promise<ReservationOutcome>;
}

/**
 * Throws the domain error of a refused reservation. Thrown inside the owner's transaction, it rolls
 * back whatever the transaction wrote before.
 */
export function assertReserved(outcome: ReservationOutcome): void {
	if (outcome.status === STATUS.reserved) {
		return;
	}

	throw refusalError(outcome);
}

export function refusalError(refusal: ReservationRefusal): Error {
	switch (refusal.status) {
		case STATUS.limitReached:
			return new ItemLimitReachedError('The owner would pass the item limit');
		case STATUS.quotaExceeded:
			return new QuotaExceededError('The bytes do not fit in the quota');
		case STATUS.budgetSpent:
			return new StorageBudgetSpentError('The bytes do not fit in what the service may hold');
		default:
			return assertUnreachable(refusal);
	}
}
