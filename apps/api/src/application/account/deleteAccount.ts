import type { UserId } from '@archeion/shared';

import { AccountConfirmationMismatchError } from '../../domain/errors';
import type { User } from '../../domain/users/user';
import type { FileStorage } from '../files/fileStorage';
import type { AuditLog } from '../shared/auditLog';
import type { FailureLog } from '../shared/failureLog';
import type { Transact } from '../shared/transact';
import { deleteQueuedObjectsOf } from '../trash/deleteQueuedObjects';
import type { ObjectDeletionQueue } from '../trash/objectDeletionQueue';

export interface AccountEraser {
	/**
	 * Under the owner's lock, in one transaction: every row the owner has goes (items, versions,
	 * links, collections, rules, notes, history, sessions), their objects are queued for deletion,
	 * and the user's row stays without its email nor its sign-in subject.
	 */
	erase(ownerId: UserId): Promise<void>;
}

// What erasing writes in one transaction: every row of the owner, and the line of the trail that says so.
export type ErasureWithTrail = {
	readonly accountEraser: AccountEraser;
	readonly auditLog: AuditLog;
};

export type DeleteAccountDependencies = {
	readonly transact: Transact<ErasureWithTrail>;
	readonly deletionQueue: ObjectDeletionQueue;
	readonly storage: FileStorage;
	readonly failureLog: FailureLog;
};

export type DeleteAccountInput = {
	readonly user: User;
	// The account's email, typed again: what nothing else asks for before something this final.
	readonly confirmation: string;
	readonly requestId: string;
};

export type DeleteAccount = (input: DeleteAccountInput) => Promise<void>;

/**
 * Deletes the account for good, as the person's right to have their data erased asks: not a soft
 * delete. The security trail keeps its lines, naming a row with nothing personal left; the next
 * sign-in with the same identity starts a new, empty account. The objects go after the commit,
 * and any that fail stay queued for the next purge.
 */
export function buildDeleteAccount(dependencies: DeleteAccountDependencies): DeleteAccount {
	return async function deleteAccount(input: DeleteAccountInput): Promise<void> {
		const isConfirmed = input.confirmation.trim().toLowerCase() === input.user.email.trim().toLowerCase();

		if (!isConfirmed) {
			throw new AccountConfirmationMismatchError('The typed email is not the account’s');
		}

		async function eraseWithTrail({ accountEraser, auditLog }: ErasureWithTrail): Promise<void> {
			await accountEraser.erase(input.user.id);
			await auditLog.record({ actorId: input.user.id, action: 'account_deleted', requestId: input.requestId });
		}

		await dependencies.transact(input.user.id, eraseWithTrail);
		await deleteQueuedObjectsOf(dependencies, input.user.id);
	};
}
