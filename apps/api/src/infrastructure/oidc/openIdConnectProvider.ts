import * as oidc from 'openid-client';
import { z } from 'zod';

import { MS_PER_SECOND } from '@archeion/shared';

import {
	type FinishSignInInput,
	type IdentityProvider,
	type SignInRequest,
	type SignInStart,
	type VerifiedIdentity,
} from '../../application/auth/identityProvider';
import { PROTOCOL } from '../../constants/archeion';
import { SignInFailedError } from '../../domain/errors';

export type OpenIdConnectSettings = {
	readonly issuerUrl: URL;
	readonly clientId: string;
	readonly clientSecret: string;
	readonly redirectUri: URL;
	// The provider's own logout address, for one that leaves `end_session_endpoint` out of its
	// discovery (Cognito's /logout); null when it has none or publishes the standard one.
	readonly logoutUrl: URL | null;
	// Where the provider sends the browser back after its logout.
	readonly postLogoutUri: URL;
};

export type ProviderLogout = {
	readonly logoutUrl: URL;
	readonly clientId: string;
	readonly postLogoutUri: URL;
};

const SCOPES = 'openid email';
const PKCE_METHOD = 'S256';

// Only verified addresses identify a person: an unverified email could belong to anyone.
const identityClaimsSchema = z.object({
	sub: z.string().min(1),
	email: z.string().min(1),
	email_verified: z.literal(true),
	auth_time: z.number().int().positive().optional(),
});
// Makes the provider ask for the credentials again, whatever session of its own it keeps.
const PROMPT_LOGIN = 'login';

/**
 * An IdentityProvider for the authorization code flow with PKCE. The provider is discovered on the
 * first sign-in, not at start: one down during a deploy would otherwise keep the whole API down,
 * public links included, when only signing in needs it. A failed discovery is tried again next time.
 */
export function createOpenIdConnectProvider(settings: OpenIdConnectSettings): IdentityProvider {
	// Plain HTTP is only reachable here for the local Dex: the config refuses it in production.
	const isLocalIssuer = settings.issuerUrl.protocol === PROTOCOL.http;
	const discoveryOptions = isLocalIssuer ? { execute: [oidc.allowInsecureRequests] } : undefined;
	let discovered: Promise<oidc.Configuration> | null = null;

	return { startSignIn, finishSignIn, buildLogoutUrl };

	function discover(): Promise<oidc.Configuration> {
		if (discovered !== null) {
			return discovered;
		}

		const attempt = oidc.discovery(settings.issuerUrl, settings.clientId, settings.clientSecret, undefined, discoveryOptions);

		discovered = attempt;
		attempt.catch(() => {
			// The error goes to the sign-in that asked; the next one discovers again.
			discovered = null;
		});

		return attempt;
	}

	async function startSignIn(request: SignInRequest): Promise<SignInStart> {
		const configuration = await discover();
		const pendingSignIn = {
			state: oidc.randomState(),
			nonce: oidc.randomNonce(),
			codeVerifier: oidc.randomPKCECodeVerifier(),
			isReauthentication: request.isReauthentication,
		};
		const codeChallenge = await oidc.calculatePKCECodeChallenge(pendingSignIn.codeVerifier);
		const parameters = {
			redirect_uri: settings.redirectUri.href,
			scope: SCOPES,
			code_challenge: codeChallenge,
			code_challenge_method: PKCE_METHOD,
			state: pendingSignIn.state,
			nonce: pendingSignIn.nonce,
			...(request.isReauthentication ? { prompt: PROMPT_LOGIN } : {}),
		};

		return { authorizationUrl: oidc.buildAuthorizationUrl(configuration, parameters), pendingSignIn };
	}

	async function finishSignIn(input: FinishSignInInput): Promise<VerifiedIdentity> {
		const { pendingSignIn } = input;
		const checks = {
			pkceCodeVerifier: pendingSignIn.codeVerifier,
			expectedState: pendingSignIn.state,
			expectedNonce: pendingSignIn.nonce,
			idTokenExpected: true,
		};
		const tokens = await exchangeCode(input.callbackUrl, checks);

		return identityOf(tokens.claims());
	}

	async function exchangeCode(
		callbackUrl: URL,
		checks: oidc.AuthorizationCodeGrantChecks,
	): Promise<oidc.TokenEndpointResponseHelpers & oidc.TokenEndpointResponse> {
		const configuration = await discover();

		try {
			return await oidc.authorizationCodeGrant(configuration, callbackUrl, checks);
		} catch (error) {
			// State, nonce, PKCE or signature did not check out, or the provider refused the code.
			throw new SignInFailedError('The provider answer did not check out', { cause: error });
		}
	}

	// Signing out of the app alone would leave the provider's session open, and the next "Sign in" on
	// that browser would get in without a password. Dex keeps no session, so it needs neither. Signing
	// out works with the provider down too: Cognito's address is configured, and the standard one is
	// left out when the provider cannot be discovered.
	async function buildLogoutUrl(): Promise<URL | null> {
		if (settings.logoutUrl !== null) {
			return logoutUrlOf({ logoutUrl: settings.logoutUrl, clientId: settings.clientId, postLogoutUri: settings.postLogoutUri });
		}

		const configuration = await discover().catch(() => null);
		const hasEndSession = configuration?.serverMetadata().end_session_endpoint !== undefined;

		if (configuration === null || !hasEndSession) {
			return null;
		}

		return oidc.buildEndSessionUrl(configuration, { client_id: settings.clientId });
	}
}

/**
 * The address that ends the provider's session in Cognito's own form, which is not the standard
 * RP-initiated logout: `client_id` and `logout_uri`, the latter registered in the app client.
 */
export function logoutUrlOf(logout: ProviderLogout): URL {
	const url = new URL(logout.logoutUrl);

	url.searchParams.set('client_id', logout.clientId);
	url.searchParams.set('logout_uri', logout.postLogoutUri.href);

	return url;
}

/**
 * The person an ID token names, by its subject and a verified email; anything else is refused.
 */
export function identityOf(claims: unknown): VerifiedIdentity {
	const parsed = identityClaimsSchema.safeParse(claims);

	if (!parsed.success) {
		throw new SignInFailedError('The ID token lacks a subject or a verified email');
	}

	const authTime = parsed.data.auth_time;

	return { subject: parsed.data.sub, email: parsed.data.email, authenticatedAt: authTime === undefined ? null : new Date(authTime * MS_PER_SECOND) };
}
