// What the browser must bring back to the callback: kept in a short-lived cookie between
// the redirect to the provider and its return.
export type PendingSignIn = {
	readonly state: string;
	readonly nonce: string;
	readonly codeVerifier: string;
	// Signing in again to confirm who one is, before an action that cannot be undone.
	readonly isReauthentication: boolean;
};

export type SignInRequest = {
	// The provider asks for the password again even when it remembers the person.
	readonly isReauthentication: boolean;
};

export type SignInStart = {
	readonly authorizationUrl: URL;
	readonly pendingSignIn: PendingSignIn;
};

export type FinishSignInInput = {
	// The full callback URL the provider redirected to, query string included.
	readonly callbackUrl: URL;
	readonly pendingSignIn: PendingSignIn;
};

// Who the account is: what finding or making it needs.
export type AccountIdentity = Pick<VerifiedIdentity, 'subject' | 'email'>;

export type VerifiedIdentity = {
	readonly subject: string;
	readonly email: string;
	// When the person typed their credentials at the provider, when it says (`auth_time`).
	readonly authenticatedAt: Date | null;
};

/**
 * The OpenID Connect provider (Cognito in production, Dex locally).
 */
export interface IdentityProvider {
	startSignIn(request: SignInRequest): Promise<SignInStart>;
	// Throws SignInFailedError when the provider's answer does not check out.
	finishSignIn(input: FinishSignInInput): Promise<VerifiedIdentity>;
	// Where to end the provider's own session after signing out, when it supports that.
	buildLogoutUrl(): URL | null;
}

export class SignInFailedError extends Error {
	override readonly name = 'SignInFailedError';
}
