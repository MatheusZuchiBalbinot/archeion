import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

import {
	accountAddressSchema,
	accountEmailRequestSchema,
	accountLinkRequestSchema,
	API_PATHS,
	demoAvailabilitySchema,
	emailChangeConfirmRequestSchema,
	HTTP_STATUS,
	passwordResetRequestSchema,
	signInRequestSchema,
	signUpRequestSchema,
	type AccountAddress,
	type AccountEmailRequest,
	type AccountLinkRequest,
	type DemoAvailability,
	type EmailChangeConfirmRequest,
	type PasswordResetRequest,
	type SignInRequest,
	type SignUpRequest,
} from '@archeion/shared';

import type { ConfirmEmail } from '../../../application/auth/confirmEmail';
import type { ConfirmEmailChange } from '../../../application/auth/confirmEmailChange';
import type { RecordFailedSignIn } from '../../../application/auth/recordFailedSignIn';
import type { RequestPasswordReset } from '../../../application/auth/requestPasswordReset';
import type { ResetPassword } from '../../../application/auth/resetPassword';
import type { SignInToDemo } from '../../../application/auth/signInToDemo';
import type { SignInWithPassword } from '../../../application/auth/signInWithPassword';
import type { SignOut } from '../../../application/auth/signOut';
import type { SignUp } from '../../../application/auth/signUp';
import { InvalidCredentialsError, NotFoundError } from '../../../domain/errors';
import { normalizeEmail } from '../../../domain/users/email';
import { networkOf, type ClientAddressOf } from '../clientAddress';
import { CLEAR_COOKIE_OPTIONS, SESSION_COOKIE, SESSION_COOKIE_OPTIONS } from '../cookies';
import { RATE_LIMITS, type PasswordGuards } from '../rateLimits';

export type AuthServices = {
	readonly signUp: SignUp;
	readonly confirmEmail: ConfirmEmail;
	readonly signInWithPassword: SignInWithPassword;
	readonly signInToDemo: SignInToDemo;
	readonly requestPasswordReset: RequestPasswordReset;
	readonly resetPassword: ResetPassword;
	readonly confirmEmailChange: ConfirmEmailChange;
	readonly signOut: SignOut;
	readonly recordFailedSignIn: RecordFailedSignIn;
};

export type AuthRoutesOptions = AuthServices &
	Pick<PasswordGuards, 'guardAccountPassword' | 'forgetAccountTries'> & {
		readonly clientAddressOf: ClientAddressOf;
		readonly isDemoMode: boolean;
	};

type SignUpRoute = { Body: SignUpRequest };
type SignInRoute = { Body: SignInRequest };
type AccountLinkRoute = { Body: AccountLinkRequest };
type PasswordResetRequestRoute = { Body: AccountEmailRequest };
type PasswordResetRoute = { Body: PasswordResetRequest };
type EmailChangeConfirmRoute = { Body: EmailChangeConfirmRequest };

/**
 * Signing up, in and out, and what the links of the account emails open. Nothing here needs a
 * session; whatever opens one sets the session cookie, the only thing the browser keeps.
 */
export async function authRoutes(app: FastifyInstance, options: AuthRoutesOptions): Promise<void> {
	const sendsEmail = { rateLimit: RATE_LIMITS.accountEmail };
	const opensLink = { rateLimit: RATE_LIMITS.accountLink };
	const addressResponse = { 200: accountAddressSchema };

	app.post<SignUpRoute>(API_PATHS.signUp, { schema: { body: signUpRequestSchema }, config: sendsEmail }, handleSignUp);
	app.post<AccountLinkRoute>(
		API_PATHS.emailVerification,
		{ schema: { body: accountLinkRequestSchema, response: addressResponse }, config: opensLink },
		handleEmailVerification,
	);
	app.post<SignInRoute>(API_PATHS.signIn, { schema: { body: signInRequestSchema }, config: { rateLimit: RATE_LIMITS.signIn } }, handleSignIn);
	app.post(API_PATHS.signOut, handleSignOut);
	app.post<PasswordResetRequestRoute>(
		API_PATHS.passwordResetRequest,
		{ schema: { body: accountEmailRequestSchema }, config: sendsEmail },
		handlePasswordResetRequest,
	);
	app.post<PasswordResetRoute>(
		API_PATHS.passwordReset,
		{ schema: { body: passwordResetRequestSchema, response: addressResponse }, config: opensLink },
		handlePasswordReset,
	);
	app.post<EmailChangeConfirmRoute>(
		API_PATHS.emailChangeConfirm,
		{ schema: { body: emailChangeConfirmRequestSchema, response: addressResponse }, config: opensLink },
		handleEmailChangeConfirm,
	);
	app.get(API_PATHS.demo, { schema: { response: { 200: demoAvailabilitySchema } } }, describeDemo);
	app.post(API_PATHS.demo, { config: { rateLimit: RATE_LIMITS.demoStart } }, handleDemo);

	// Accepted whatever the address: a new account, one waiting for its confirmation and one already
	// open all answer the same, and the email says the rest to whoever owns the inbox.
	async function handleSignUp(request: FastifyRequest<SignUpRoute>, reply: FastifyReply): Promise<FastifyReply> {
		const { email, password, language } = request.body;

		await options.signUp({ email, password, language });

		return reply.code(HTTP_STATUS.accepted).send();
	}

	// Confirms the address and nothing more: the person signs in with the password they chose. A
	// session here would open an account someone else signed up for to whoever clicked its link.
	async function handleEmailVerification(request: FastifyRequest<AccountLinkRoute>): Promise<AccountAddress> {
		return options.confirmEmail({ token: request.body.token, requestId: request.id });
	}

	async function handleSignIn(request: FastifyRequest<SignInRoute>, reply: FastifyReply): Promise<FastifyReply> {
		const { email, password } = request.body;
		const signInInput = { email, password, requestId: request.id };
		const { sessionToken } = await options.guardAccountPassword(request, normalizeEmail(email), () =>
			recordingFailure(request, () => options.signInWithPassword(signInInput)),
		);

		await endPreviousSession(request);
		reply.setCookie(SESSION_COOKIE, sessionToken, SESSION_COOKIE_OPTIONS);

		return reply.code(HTTP_STATUS.noContent).send();
	}

	async function handleSignOut(request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
		await endPreviousSession(request);
		reply.clearCookie(SESSION_COOKIE, CLEAR_COOKIE_OPTIONS);

		return reply.code(HTTP_STATUS.noContent).send();
	}

	async function handlePasswordResetRequest(request: FastifyRequest<PasswordResetRequestRoute>, reply: FastifyReply): Promise<FastifyReply> {
		await options.requestPasswordReset({ email: request.body.email, language: request.body.language });

		return reply.code(HTTP_STATUS.accepted).send();
	}

	// Every session of the account ends, this browser's too, and the wrong passwords counted against
	// the account so far are forgotten: whoever typed them is now locked out by the new password.
	async function handlePasswordReset(request: FastifyRequest<PasswordResetRoute>, reply: FastifyReply): Promise<AccountAddress> {
		const { token, password, language } = request.body;
		const reset = await options.resetPassword({ token, password, language, requestId: request.id });

		await options.forgetAccountTries(request, reset.email);
		reply.clearCookie(SESSION_COOKIE, CLEAR_COOKIE_OPTIONS);

		return reset;
	}

	async function handleEmailChangeConfirm(request: FastifyRequest<EmailChangeConfirmRoute>): Promise<AccountAddress> {
		const { token, language } = request.body;
		const sessionToken = request.cookies[SESSION_COOKIE] ?? null;

		return options.confirmEmailChange({ token, sessionToken, language, requestId: request.id });
	}

	function describeDemo(): DemoAvailability {
		return { isAvailable: options.isDemoMode };
	}

	// The shared demonstration: a session for its account, opened with no password. It never counts as
	// a recent sign-in, so nothing that asks for one opens to it.
	async function handleDemo(request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
		if (!options.isDemoMode) {
			throw new NotFoundError('There is no demonstration on this server');
		}

		await endPreviousSession(request);

		const { sessionToken } = await options.signInToDemo(request.id);

		reply.setCookie(SESSION_COOKIE, sessionToken, SESSION_COOKIE_OPTIONS);

		return reply.code(HTTP_STATUS.noContent).send();
	}

	// A wrong email or password goes into the trail with the network it came from. Best effort: a
	// failure to write it must not turn the answer into a 500.
	async function recordingFailure<T>(request: FastifyRequest, work: () => Promise<T>): Promise<T> {
		try {
			return await work();
		} catch (error) {
			if (error instanceof InvalidCredentialsError) {
				await recordFailure(request);
			}

			throw error;
		}
	}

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
