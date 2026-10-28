import { randomUUID } from 'node:crypto';

import {
	SignInFailedError,
	type FinishSignInInput,
	type IdentityProvider,
	type SignInStart,
	type VerifiedIdentity,
} from '../application/auth/identityProvider';

export type FakeIdentityProvider = IdentityProvider & {
	// What the provider would hand back for a person who typed their password: a one-time code.
	issueCode: (identity: VerifiedIdentity) => string;
};

export const FAKE_AUTHORIZATION_URL = 'https://idp.test/authorize';

/**
 * Stands in for Cognito and Dex: the only external I/O the API tests replace. It checks the
 * `state` and burns each code on first use, like a real provider.
 */
export function createFakeIdentityProvider(): FakeIdentityProvider {
	const identitiesByCode = new Map<string, VerifiedIdentity>();

	return { startSignIn, finishSignIn, buildLogoutUrl: () => null, issueCode };

	async function startSignIn(): Promise<SignInStart> {
		const pendingSignIn = { state: randomUUID(), nonce: randomUUID(), codeVerifier: randomUUID() };
		const authorizationUrl = new URL(FAKE_AUTHORIZATION_URL);

		authorizationUrl.searchParams.set('state', pendingSignIn.state);

		return { authorizationUrl, pendingSignIn };
	}

	async function finishSignIn(input: FinishSignInInput): Promise<VerifiedIdentity> {
		const { searchParams } = input.callbackUrl;
		const code = searchParams.get('code') ?? '';
		const identity = identitiesByCode.get(code);
		const isStateValid = searchParams.get('state') === input.pendingSignIn.state;

		identitiesByCode.delete(code);

		if (identity === undefined || !isStateValid) {
			throw new SignInFailedError('Unknown code or state mismatch');
		}

		return identity;
	}

	function issueCode(identity: VerifiedIdentity): string {
		const code = randomUUID();

		identitiesByCode.set(code, identity);

		return code;
	}
}
