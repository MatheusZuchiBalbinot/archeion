import type { FastifyBaseLogger, FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';

import {
	API_PATHS,
	demoAvailabilitySchema,
	HTTP_STATUS,
	MS_PER_SECOND,
	REAUTHENTICATE_PARAM,
	REAUTHENTICATE_VALUE,
	RETURN_TO_PARAM,
	safeReturnPath,
	SIGN_IN_ERROR_PARAM,
	signOutResponseSchema,
	WEB_ROUTES,
	type DemoAvailability,
	type SignInError,
	type SignOutResponse,
} from '@archeion/shared';

import type { CompleteSignIn } from '../../../application/auth/completeSignIn';
import { type FinishSignInInput, type IdentityProvider, type PendingSignIn, type VerifiedIdentity } from '../../../application/auth/identityProvider';
import type { RecordFailedSignIn } from '../../../application/auth/recordFailedSignIn';
import { RECENT_SIGN_IN_SECONDS } from '../../../application/auth/sessionPolicy';
import type { SignOut } from '../../../application/auth/signOut';
import { NotFoundError, SignInFailedError } from '../../../domain/errors';
import { DEMO_IDENTITY } from '../../../domain/users/demoAccount';
import { networkOf, type ClientAddressOf } from '../clientAddress';
import { CLEAR_COOKIE_OPTIONS, SESSION_COOKIE, SESSION_COOKIE_OPTIONS, SIGN_IN_COOKIE, SIGN_IN_COOKIE_OPTIONS } from '../cookies';
import { RATE_LIMITS } from '../rateLimits';

export type AuthServices = {
	readonly identityProvider: IdentityProvider;
	readonly completeSignIn: CompleteSignIn;
	readonly signOut: SignOut;
	readonly recordFailedSignIn: RecordFailedSignIn;
};

export type AuthRoutesOptions = AuthServices & {
	readonly appOrigin: string;
	readonly clientAddressOf: ClientAddressOf;
	readonly isDemoMode: boolean;
};

const MAX_CALLBACK_PARAM_LENGTH = 2048;

// What the sign-in cookie keeps across the round trip: the provider's pending sign-in, and the page
// of the app to come back to.
const signInCookieSchema = z.object({
	state: z.string().min(1),
	nonce: z.string().min(1),
	codeVerifier: z.string().min(1),
	isReauthentication: z.boolean(),
	returnTo: z.string().nullable().default(null),
});

type SignInCookie = PendingSignIn & { readonly returnTo: string | null };

// `?reauthenticate=true`: signing in again to confirm who one is, before an action that cannot be
// undone. `?next=/folders/…`: the page that sent the person to sign in, checked before it is kept.
const signInQuerySchema = z.object({
	[REAUTHENTICATE_PARAM]: z.literal(REAUTHENTICATE_VALUE).optional(),
	[RETURN_TO_PARAM]: z.string().max(MAX_CALLBACK_PARAM_LENGTH).optional(),
});

type SignInRoute = { Querystring: z.output<typeof signInQuerySchema> };

// The callback carries `code` and `state`, or `error` when the person or the provider gave up.
// openid-client reads them from the URL; the schema only bounds what reaches it.
const callbackParam = z.string().max(MAX_CALLBACK_PARAM_LENGTH).optional();
const callbackQuerySchema = z.looseObject({ code: callbackParam, state: callbackParam, error: callbackParam, iss: callbackParam });

const SIGN_IN_FAILED: SignInError = 'sign_in_failed';
const SIGN_IN_FAILED_PATH = `${WEB_ROUTES.signIn}?${new URLSearchParams({ [SIGN_IN_ERROR_PARAM]: SIGN_IN_FAILED }).toString()}`;

/**
 * The sign-in round trip through the OIDC provider, and sign-out. The API is the client (a BFF):
 * the provider's tokens never reach the browser, which only holds the session cookie.
 */
export async function authRoutes(app: FastifyInstance, options: AuthRoutesOptions): Promise<void> {
	const { identityProvider } = options;
	const limited = { rateLimit: RATE_LIMITS.signIn };

	app.get<SignInRoute>(API_PATHS.signIn, { schema: { querystring: signInQuerySchema }, config: limited }, handleSignIn);
	app.get(API_PATHS.signInCallback, { schema: { querystring: callbackQuerySchema }, config: limited }, handleCallback);
	app.post(API_PATHS.signOut, { schema: { response: { 200: signOutResponseSchema } } }, handleSignOut);
	app.get(API_PATHS.demo, { schema: { response: { 200: demoAvailabilitySchema } } }, describeDemo);
	app.post(API_PATHS.demo, { config: { rateLimit: RATE_LIMITS.demoStart } }, handleDemo);

	async function handleSignIn(request: FastifyRequest<SignInRoute>, reply: FastifyReply): Promise<FastifyReply> {
		const isReauthentication = request.query[REAUTHENTICATE_PARAM] === REAUTHENTICATE_VALUE;
		const { authorizationUrl, pendingSignIn } = await identityProvider.startSignIn({ isReauthentication });
		// Only a page of this app: anything else is dropped, never followed (an open redirect).
		const signInCookie: SignInCookie = { ...pendingSignIn, returnTo: safeReturnPath(request.query[RETURN_TO_PARAM]) };

		reply.setCookie(SIGN_IN_COOKIE, encodeSignInCookie(signInCookie), SIGN_IN_COOKIE_OPTIONS);

		return reply.redirect(authorizationUrl.href);
	}

	// The only GET that changes state: that is how the OAuth callback works. The `state` from the
	// sign-in cookie, matched by openid-client, is what ties the answer to this browser.
	async function handleCallback(request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
		const pendingSignIn = decodeSignInCookie(request.cookies[SIGN_IN_COOKIE]);

		reply.clearCookie(SIGN_IN_COOKIE, CLEAR_COOKIE_OPTIONS);

		if (pendingSignIn === null) {
			request.log.warn('sign-in callback without a pending sign-in');

			return reply.redirect(SIGN_IN_FAILED_PATH);
		}

		const finishInput = { callbackUrl: new URL(request.url, options.appOrigin), pendingSignIn };
		const identity = await finishSignInOrNull(finishInput, request.log);

		const isStaleReauthentication = pendingSignIn.isReauthentication && !isRecentSignIn(identity);

		if (identity === null || isStaleReauthentication) {
			await recordFailure(request);

			return reply.redirect(SIGN_IN_FAILED_PATH);
		}

		await endPreviousSession(request);

		const { sessionToken } = await options.completeSignIn({ identity, requestId: request.id });

		reply.setCookie(SESSION_COOKIE, sessionToken, SESSION_COOKIE_OPTIONS);

		return reply.redirect(landingOf(pendingSignIn));
	}

	async function handleSignOut(request: FastifyRequest, reply: FastifyReply): Promise<SignOutResponse> {
		await endPreviousSession(request);
		reply.clearCookie(SESSION_COOKIE, CLEAR_COOKIE_OPTIONS);

		return { logoutUrl: (await identityProvider.buildLogoutUrl())?.href ?? null };
	}

	function describeDemo(): DemoAvailability {
		return { isAvailable: options.isDemoMode };
	}

	// The shared demonstration: a session for its account, opened as a sign-in would, with no provider
	// to ask. It never counts as a recent sign-in, so nothing that asks for one opens to it.
	async function handleDemo(request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
		if (!options.isDemoMode) {
			throw new NotFoundError('There is no demonstration on this server');
		}

		await endPreviousSession(request);

		const identity: VerifiedIdentity = { ...DEMO_IDENTITY, authenticatedAt: null };
		const { sessionToken } = await options.completeSignIn({ identity, requestId: request.id });

		reply.setCookie(SESSION_COOKIE, sessionToken, SESSION_COOKIE_OPTIONS);

		return reply.code(HTTP_STATUS.noContent).send();
	}

	async function finishSignInOrNull(input: FinishSignInInput, log: FastifyBaseLogger): Promise<VerifiedIdentity | null> {
		try {
			return await identityProvider.finishSignIn(input);
		} catch (error) {
			if (!(error instanceof SignInFailedError)) {
				throw error;
			}

			// Only names, never the provider's response: it could echo a code or a token.
			const causeName = error.cause instanceof Error ? error.cause.name : undefined;

			log.warn({ reason: error.message, causeName }, 'sign-in failed');

			return null;
		}
	}

	// Into the trail with the network it came from; a failure to write it must not hide the redirect.
	async function recordFailure(request: FastifyRequest): Promise<void> {
		try {
			await options.recordFailedSignIn({ clientNetwork: networkOf(options.clientAddressOf(request)), requestId: request.id });
		} catch (error) {
			request.log.warn({ err: error }, 'could not record a failed sign-in');
		}
	}

	// A browser that signs in again, or out, drops the session it had: one cookie, one session.
	async function endPreviousSession(request: FastifyRequest): Promise<void> {
		const previousToken = request.cookies[SESSION_COOKIE];

		if (previousToken === undefined) {
			return;
		}

		await options.signOut({ sessionToken: previousToken, requestId: request.id });
	}
}

// Signing in again comes back where the action that asked for it waits, to be asked again; a first
// sign-in, to the page that sent the person (checked again: the cookie came back from the browser).
function landingOf(signInCookie: SignInCookie): string {
	if (signInCookie.isReauthentication) {
		return WEB_ROUTES.account;
	}

	return safeReturnPath(signInCookie.returnTo) ?? WEB_ROUTES.home;
}

function encodeSignInCookie(signInCookie: SignInCookie): string {
	return Buffer.from(JSON.stringify(signInCookie), 'utf8').toString('base64url');
}

function decodeSignInCookie(cookieValue: string | undefined): SignInCookie | null {
	if (cookieValue === undefined) {
		return null;
	}

	const json = Buffer.from(cookieValue, 'base64url').toString('utf8');
	const parsed = signInCookieSchema.safeParse(parseJsonOrNull(json));

	return parsed.success ? parsed.data : null;
}

function parseJsonOrNull(text: string): unknown {
	try {
		return JSON.parse(text);
	} catch {
		// A cookie that is not JSON is treated as no pending sign-in, and the person starts over.
		return null;
	}
}

// The provider must say when the credentials were typed, and it must be just now. One that leaves it
// out may have answered `prompt=login` from its own session, without asking for anything: Cognito
// and the local Dex both say it.
function isRecentSignIn(identity: VerifiedIdentity | null): boolean {
	const authenticatedAt = identity?.authenticatedAt ?? null;

	if (authenticatedAt === null) {
		return false;
	}

	return Date.now() - authenticatedAt.getTime() <= RECENT_SIGN_IN_SECONDS * MS_PER_SECOND;
}
