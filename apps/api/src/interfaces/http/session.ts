import type { FastifyInstance, FastifyRequest } from 'fastify';

import type { AuthenticateSession } from '../../application/auth/authenticateSession';
import type { User } from '../../domain/users/user';
import { SESSION_COOKIE } from './cookies';
import { UnauthenticatedError } from './httpErrors';

declare module 'fastify' {
	interface FastifyRequest {
		currentUser: User | null;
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
}

/**
 * Inside the scope it is called on, every request needs a valid session cookie.
 */
export function requireSession(scope: FastifyInstance, authenticateSession: AuthenticateSession): void {
	scope.addHook('preHandler', authenticate);

	async function authenticate(request: FastifyRequest): Promise<void> {
		const sessionToken = request.cookies[SESSION_COOKIE];

		if (sessionToken === undefined) {
			throw new UnauthenticatedError('No session cookie');
		}

		const user = await authenticateSession(sessionToken);

		if (user === null) {
			throw new UnauthenticatedError('The session is not active');
		}

		request.currentUser = user;
	}
}

export function getCurrentUser(request: FastifyRequest): User {
	if (request.currentUser === null) {
		throw new UnauthenticatedError('Route registered outside a session scope');
	}

	return request.currentUser;
}
