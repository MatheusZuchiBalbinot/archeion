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
		// Null outside a session scope, and for the demonstration, which has no password.
		sessionAuthenticatedAt: Date | null;
		// Null outside a session scope.
		sessionId: string | null;
	}
}

export type SessionScopeServices = {
	readonly authenticateSession: AuthenticateSession;
};

/** Null until a session scope fills it; registered on the root app so the property exists outside the scopes too. */
export function registerCurrentUser(app: FastifyInstance): void {
	app.decorateRequest('currentUser', null);
	app.decorateRequest('sessionAuthenticatedAt', null);
	app.decorateRequest('sessionId', null);
}

export function requireSession(scope: FastifyInstance, authenticateSession: AuthenticateSession): void {
	// Before the body is validated: without a session the answer is 401, so a stranger learns nothing of a route's
	// fields. After the root's load shedding and before the rate limits, which count a signed-in person by id.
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
		// The id, which names no one, never the email. The reply's logger too, which writes the completion line.
		request.log = request.log.child({ userId: session.user.id });
		reply.log = request.log;
	}
}

/**
 * At sign-in or again since (`reauthenticate`): a session left open on a shared computer is not enough to end the
 * account.
 */
export function requireRecentSignIn(request: FastifyRequest): void {
	const authenticatedAt = request.sessionAuthenticatedAt;
	const isRecent =
		authenticatedAt !== null && Date.now() - authenticatedAt.getTime() <= RECENT_SIGN_IN_SECONDS * MS_PER_SECOND;

	if (!isRecent) {
		throw new ReauthenticationRequiredError('The sign-in is too old for this action');
	}
}

/** Inside a session scope, where `requireSession` already checked it. */
export function getSessionToken(request: FastifyRequest): string {
	const sessionToken = request.cookies[SESSION_COOKIE];

	if (sessionToken === undefined) {
		throw new UnauthenticatedError('Route registered outside a session scope');
	}

	return sessionToken;
}

/** Inside a session scope. */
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
