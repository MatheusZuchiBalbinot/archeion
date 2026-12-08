import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

import { MS_PER_SECOND } from '@archeion/shared';

import type { AuthenticateSession } from '../../application/auth/authenticateSession';
import { RECENT_SIGN_IN_SECONDS } from '../../application/auth/sessionPolicy';
import type { User } from '../../domain/users/user';
import { SESSION_COOKIE } from './cookies';
import { ReauthenticationRequiredError, UnauthenticatedError } from './httpErrors';

declare module 'fastify' {
	interface FastifyRequest {
		currentUser: User | null;
		// When the person last typed their password in this session; null outside a session scope, and
		// for the demonstration, which has none.
		sessionAuthenticatedAt: Date | null;
		// The session's id, null outside a session scope: what a session's own data is kept under.
		sessionId: string | null;
	}
}

// What the session scope needs to let a request in.
export type SessionScopeServices = {
	readonly authenticateSession: AuthenticateSession;
};

/**
 * Gives every request a `currentUser`, null until a session scope fills it. Registered on the
 * root app so the property exists, as null, outside the session scopes too.
 */
export function registerCurrentUser(app: FastifyInstance): void {
	app.decorateRequest('currentUser', null);
	app.decorateRequest('sessionAuthenticatedAt', null);
	app.decorateRequest('sessionId', null);
}

/**
 * Inside the scope it is called on, every request needs a valid session cookie.
 */
export function requireSession(scope: FastifyInstance, authenticateSession: AuthenticateSession): void {
	// Before the body is validated: without a session the answer is 401, whatever was sent, so a
	// stranger learns nothing of a route's fields. After the root's load shedding, which runs first in
	// this step, and before the rate limits, which count a signed-in person by id.
	scope.addHook('preValidation', authenticate);

	async function authenticate(request: FastifyRequest, reply: FastifyReply): Promise<void> {
		const sessionToken = request.cookies[SESSION_COOKIE];

		if (sessionToken === undefined) {
			throw new UnauthenticatedError('No session cookie');
		}

		const session = await authenticateSession(sessionToken);

		if (session === null) {
			throw new UnauthenticatedError('The session is not active');
		}

		request.currentUser = session.user;
		request.sessionAuthenticatedAt = session.authenticatedAt;
		request.sessionId = session.sessionId;
		// Every later line of this request says whose it was: the id, which names no one, never the email.
		// The reply's logger too, which writes the completion line.
		request.log = request.log.child({ userId: session.user.id });
		reply.log = request.log;
	}
}

/**
 * For actions that cannot be undone: the password must have been typed in the last few minutes, at
 * sign-in or again since (`reauthenticate`). A session left open on a shared computer is not enough
 * to end the account.
 */
export function requireRecentSignIn(request: FastifyRequest): void {
	const authenticatedAt = request.sessionAuthenticatedAt;
	const isRecent = authenticatedAt !== null && Date.now() - authenticatedAt.getTime() <= RECENT_SIGN_IN_SECONDS * MS_PER_SECOND;

	if (!isRecent) {
		throw new ReauthenticationRequiredError('The sign-in is too old for this action');
	}
}

/**
 * The session cookie of a request inside a session scope, where `requireSession` already checked it.
 */
export function getSessionToken(request: FastifyRequest): string {
	const sessionToken = request.cookies[SESSION_COOKIE];

	if (sessionToken === undefined) {
		throw new UnauthenticatedError('Route registered outside a session scope');
	}

	return sessionToken;
}

/**
 * The id of the session of a request inside a session scope.
 */
export function getSessionId(request: FastifyRequest): string {
	if (request.sessionId === null) {
		throw new UnauthenticatedError('Route registered outside a session scope');
	}

	return request.sessionId;
}

export function getCurrentUser(request: FastifyRequest): User {
	if (request.currentUser === null) {
		throw new UnauthenticatedError('Route registered outside a session scope');
	}

	return request.currentUser;
}
