import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';

import { SignInFailedError } from '../../domain/errors';
import { createOpenIdConnectProvider, identityOf, logoutUrlOf } from './openIdConnectProvider';

const SUBJECT = 'CiQwOGE4Njg0Yi1kYjg4LTRiNzMtOTBhOS0zY2QxNjYxZjU0NjYSBWxvY2Fs';
const EMAIL = 'ana@example.com';

describe('createOpenIdConnectProvider', () => {
	let server: Server | null = null;

	afterEach(async () => {
		await new Promise((resolve) => server?.close(resolve) ?? resolve(undefined));
		server = null;
	});

	// What a provider publishes at its discovery address, enough to start a sign-in.
	function serveDiscovery(port: number): Promise<void> {
		const issuer = `http://127.0.0.1:${String(port)}`;
		const metadata = {
			issuer,
			authorization_endpoint: `${issuer}/auth`,
			token_endpoint: `${issuer}/token`,
			jwks_uri: `${issuer}/keys`,
			response_types_supported: ['code'],
		};

		server = createServer((_request, response) => {
			response.setHeader('content-type', 'application/json');
			response.end(JSON.stringify(metadata));
		});

		return new Promise((resolve) => server?.listen(port, '127.0.0.1', () => resolve()));
	}

	async function freePort(): Promise<number> {
		const probe = createServer();

		await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', () => resolve()));

		const { port } = probe.address() as AddressInfo;

		await new Promise((resolve) => probe.close(resolve));

		return port;
	}

	// A provider down during a deploy would otherwise keep the whole API down, public links included.
	it('starts with the provider down, fails only the sign-in, and signs in once the provider is back', async () => {
		const port = await freePort();
		const settings = {
			issuerUrl: new URL(`http://127.0.0.1:${String(port)}`),
			clientId: 'archeion',
			clientSecret: 'secret',
			redirectUri: new URL('http://localhost:5173/api/auth/callback'),
			logoutUrl: null,
			postLogoutUri: new URL('http://localhost:5173/sign-in'),
		};
		const provider = createOpenIdConnectProvider(settings);
		const request = { isReauthentication: false };
		const cognitoLogout = new URL('https://archeion.auth.us-east-1.amazoncognito.com/logout');

		await expect(provider.startSignIn(request)).rejects.toThrow();
		// Signing out never waits on the provider: with its own logout address or without one.
		expect(await provider.buildLogoutUrl()).toBeNull();
		expect((await createOpenIdConnectProvider({ ...settings, logoutUrl: cognitoLogout }).buildLogoutUrl())?.pathname).toBe('/logout');

		await serveDiscovery(port);

		const { authorizationUrl } = await provider.startSignIn(request);

		expect(authorizationUrl.pathname).toBe('/auth');
	});
});

describe('logoutUrlOf', () => {
	// Cognito keeps a session of its own and leaves `end_session_endpoint` out of its discovery: without
	// its /logout, the next person to press "Sign in" on the same browser enters without a password.
	it("ends the provider's session through its own logout address, coming back to the sign-in page", () => {
		const logoutUrl = new URL('https://archeion.auth.us-east-1.amazoncognito.com/logout');
		const postLogoutUri = new URL('https://archeion.example/sign-in');

		const url = logoutUrlOf({ logoutUrl, clientId: 'client-1', postLogoutUri });

		expect(url.origin + url.pathname).toBe(logoutUrl.href);
		expect(url.searchParams.get('client_id')).toBe('client-1');
		expect(url.searchParams.get('logout_uri')).toBe(postLogoutUri.href);
	});
});

describe('identityOf', () => {
	it('names the person by the subject and the verified email', () => {
		expect(identityOf({ sub: SUBJECT, email: EMAIL, email_verified: true, name: 'Ana' })).toEqual({
			subject: SUBJECT,
			email: EMAIL,
			authenticatedAt: null,
		});
	});

	it('reads when the credentials were typed, when the provider says', () => {
		const authTimeSeconds = 1_800_000_000;

		expect(identityOf({ sub: SUBJECT, email: EMAIL, email_verified: true, auth_time: authTimeSeconds }).authenticatedAt).toEqual(
			new Date(authTimeSeconds * 1000),
		);
	});

	// An address the provider has not verified could be anyone's: it must never sign in as its owner.
	it.each([
		['an unverified email', { sub: SUBJECT, email: EMAIL, email_verified: false }],
		['no word on the email', { sub: SUBJECT, email: EMAIL }],
		['"true" written as text', { sub: SUBJECT, email: EMAIL, email_verified: 'true' }],
		['no email', { sub: SUBJECT, email_verified: true }],
		['no subject', { email: EMAIL, email_verified: true }],
	])('refuses a token with %s', (_case, claims) => {
		expect(() => identityOf(claims)).toThrow(SignInFailedError);
	});
});
