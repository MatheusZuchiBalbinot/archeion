import type { CompleteSignIn, SignedIn } from './completeSignIn';
import type { AccountRepository } from './ports';

export type SignInToDemoDependencies = {
	readonly accounts: Pick<AccountRepository, 'findOrCreateDemo'>;
	readonly completeSignIn: CompleteSignIn;
};

export type SignInToDemo = (requestId: string) => Promise<SignedIn>;

/**
 * A session for the shared demonstration, opened without a password. It never counts as a recent
 * sign-in, so nothing that asks for one opens to it.
 */
export function buildSignInToDemo({ accounts, completeSignIn }: SignInToDemoDependencies): SignInToDemo {
	return async function signInToDemo(requestId: string): Promise<SignedIn> {
		const user = await accounts.findOrCreateDemo();

		return completeSignIn({ user, authenticatedAt: null, requestId });
	};
}
