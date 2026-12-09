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
 * Erased as any account is (its rows, its objects, every visitor's session), then made again with the sample drive. The
 * next "Try it" opens the new account.
 */
export function buildResetDemoAccount({
	accounts,
	deleteAccount,
	samples,
}: ResetDemoAccountDependencies): ResetDemoAccount {
	return async function resetDemoAccount(requestId: string): Promise<User> {
		const previous = await accounts.findOrCreateDemo();

		await deleteAccount({ user: previous, confirmation: previous.email, requestId });

		const fresh = await accounts.findOrCreateDemo();

		await samples.write(fresh.id, fresh.rootFolderId);

		return fresh;
	};
}
