import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

import {
	API_PATHS,
	emailChangeRequestSchema,
	HTTP_STATUS,
	passwordChangeRequestSchema,
	reauthenticateRequestSchema,
	type EmailChangeRequest,
	type PasswordChangeRequest,
	type ReauthenticateRequest,
} from '@archeion/shared';

import type { ChangePassword } from '../../../application/auth/changePassword';
import type { Reauthenticate } from '../../../application/auth/reauthenticate';
import type { RequestEmailChange } from '../../../application/auth/requestEmailChange';
import { RATE_LIMITS, type AccountPasswordGuard } from '../rateLimits';
import { getCurrentUser, getSessionToken } from '../session';

export type CredentialServices = {
	readonly reauthenticate: Reauthenticate;
	readonly changePassword: ChangePassword;
	readonly requestEmailChange: RequestEmailChange;
};

export type CredentialRoutesOptions = CredentialServices & {
	readonly guardAccountPassword: AccountPasswordGuard;
};

type ReauthenticateRoute = { Body: ReauthenticateRequest };
type PasswordChangeRoute = { Body: PasswordChangeRequest };
type EmailChangeRoute = { Body: EmailChangeRequest };

/**
 * What the signed-in person does with their own credentials, each behind the current password and
 * the same count of wrong ones as signing in: a session left open is not a way to guess it.
 * Registered inside a session scope; closed to the demonstration, which has no password.
 */
export async function credentialRoutes(app: FastifyInstance, options: CredentialRoutesOptions): Promise<void> {
	const typesPassword = { rateLimit: RATE_LIMITS.accountPassword };

	app.post<ReauthenticateRoute>(
		API_PATHS.reauthenticate,
		{ schema: { body: reauthenticateRequestSchema }, config: typesPassword },
		handleReauthenticate,
	);
	app.put<PasswordChangeRoute>(API_PATHS.mePassword, { schema: { body: passwordChangeRequestSchema }, config: typesPassword }, handlePasswordChange);
	// The tighter limit of the two: it types the password, and it sends an email.
	app.post<EmailChangeRoute>(
		API_PATHS.meEmail,
		{ schema: { body: emailChangeRequestSchema }, config: { rateLimit: RATE_LIMITS.accountEmail } },
		handleEmailChange,
	);

	// The password typed again, so the actions that cannot be undone open for the next few minutes.
	async function handleReauthenticate(request: FastifyRequest<ReauthenticateRoute>, reply: FastifyReply): Promise<FastifyReply> {
		const user = getCurrentUser(request);
		const input = { userId: user.id, sessionToken: getSessionToken(request), password: request.body.password };

		await options.guardAccountPassword(request, user.email, () => options.reauthenticate(input));

		return reply.code(HTTP_STATUS.noContent).send();
	}

	// The other sessions end; this one stays, as a recent sign-in.
	async function handlePasswordChange(request: FastifyRequest<PasswordChangeRoute>, reply: FastifyReply): Promise<FastifyReply> {
		const user = getCurrentUser(request);
		const { currentPassword, newPassword, language } = request.body;
		const input = { user, sessionToken: getSessionToken(request), currentPassword, newPassword, language, requestId: request.id };

		await options.guardAccountPassword(request, user.email, () => options.changePassword(input));

		return reply.code(HTTP_STATUS.noContent).send();
	}

	// Accepted whether the address is free or not: the email to it says which, to its owner only.
	async function handleEmailChange(request: FastifyRequest<EmailChangeRoute>, reply: FastifyReply): Promise<FastifyReply> {
		const user = getCurrentUser(request);
		const { password, email, language } = request.body;
		const input = { user, password, newEmail: email, language };

		await options.guardAccountPassword(request, user.email, () => options.requestEmailChange(input));

		return reply.code(HTTP_STATUS.accepted).send();
	}
}
