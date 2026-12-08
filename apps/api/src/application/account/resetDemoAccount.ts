import type { User } from '../../domain/users/user';
import type { AccountRepository } from '../auth/ports';
import type { DeleteAccount } from './deleteAccount';
import type { SampleDrive } from './startWithSamples';

export type ResetDemoAccountDependencies = {
	readonly accounts: Pick<AccountRepository, 'findOrCreateDemo'>;
	readonly deleteAccount: DeleteAccount;
	readonly samples: SampleDrive;
};

export type ResetDemoAccount = (requestId: string) => Promise<User>;

/**
 * The shared demonstration as new: the account is erased as any account is (its rows, its objects
 * queued for deletion, every visitor's session), then made again with the sample drive at its root.
 * Whatever visitors did, links included, is gone; the next "Try it" opens the new account.
 */
export function buildResetDemoAccount({ accounts, deleteAccount, samples }: ResetDemoAccountDependencies): ResetDemoAccount {
	return async function resetDemoAccount(requestId: string): Promise<User> {
		const previous = await accounts.findOrCreateDemo();

		await deleteAccount({ user: previous, confirmation: previous.email, requestId });

		const fresh = await accounts.findOrCreateDemo();

		await samples.write(fresh.id, fresh.rootFolderId);

		return fresh;
	};
}
