import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

import { API_PATHS, meResponseSchema, signOutResponseSchema, type MeResponse, type SignOutResponse } from '@archeion/shared';

import type { IdentityProvider } from '../../../application/auth/identityProvider';
import type { SignOutEverywhere } from '../../../application/auth/signOut';
import { CLEAR_COOKIE_OPTIONS, SESSION_COOKIE } from '../cookies';
import { getCurrentUser } from '../session';

export type SessionRoutesOptions = {
	readonly identityProvider: IdentityProvider;
	readonly signOutEverywhere: SignOutEverywhere;
};

/**
 * Routes about the signed-in person. Registered inside a session scope.
 */
export async function sessionRoutes(app: FastifyInstance, options: SessionRoutesOptions): Promise<void> {
	app.get(API_PATHS.me, { schema: { response: { 200: meResponseSchema } } }, handleMe);
	app.post(API_PATHS.signOutEverywhere, { schema: { response: { 200: signOutResponseSchema } } }, handleSignOutEverywhere);

	async function handleMe(request: FastifyRequest): Promise<MeResponse> {
		const user = getCurrentUser(request);

		return { id: user.id, email: user.email, rootFolderId: user.rootFolderId };
	}

	async function handleSignOutEverywhere(request: FastifyRequest, reply: FastifyReply): Promise<SignOutResponse> {
		const user = getCurrentUser(request);

		await options.signOutEverywhere({ userId: user.id, requestId: request.id });
		reply.clearCookie(SESSION_COOKIE, CLEAR_COOKIE_OPTIONS);

		return { logoutUrl: options.identityProvider.buildLogoutUrl()?.href ?? null };
	}
}
