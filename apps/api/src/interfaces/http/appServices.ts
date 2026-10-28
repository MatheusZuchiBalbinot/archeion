import type { AuthenticateSession } from '../../application/auth/authenticateSession';
import type { CompleteSignIn } from '../../application/auth/completeSignIn';
import type { IdentityProvider } from '../../application/auth/identityProvider';
import type { SignOut, SignOutEverywhere } from '../../application/auth/signOut';

// What the HTTP layer needs from the rest of the app: use cases and the identity provider.
export type AppServices = {
	readonly checkDatabase: () => Promise<boolean>;
	readonly identityProvider: IdentityProvider;
	readonly completeSignIn: CompleteSignIn;
	readonly authenticateSession: AuthenticateSession;
	readonly signOut: SignOut;
	readonly signOutEverywhere: SignOutEverywhere;
};
