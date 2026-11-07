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
		// When the person signed in to open the session; null outside a session scope.
		sessionStartedAt: Date | null;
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
	app.decorateRequest('sessionStartedAt', null);
}

/**
 * Inside the scope it is called on, every request needs a valid session cookie.
 */
export function requireSession(scope: FastifyInstance, authenticateSession: AuthenticateSession): void {
	scope.addHook('preHandler', authenticate);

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
		request.sessionStartedAt = session.startedAt;
		// Every later line of this request says whose it was: the id, which names no one, never the email.
		// The reply's logger too, which writes the completion line.
		request.log = request.log.child({ userId: session.user.id });
		reply.log = request.log;
	}
}

/**
 * For actions that cannot be undone: the session must come from a sign-in of the last few minutes,
 * or the person signs in again first.
 */
export function requireRecentSignIn(request: FastifyRequest): void {
	const startedAt = request.sessionStartedAt;
	const isRecent = startedAt !== null && Date.now() - startedAt.getTime() <= RECENT_SIGN_IN_SECONDS * MS_PER_SECOND;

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

export function getCurrentUser(request: FastifyRequest): User {
	if (request.currentUser === null) {
		throw new UnauthenticatedError('Route registered outside a session scope');
	}

	return request.currentUser;
}
