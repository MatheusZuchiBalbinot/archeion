import { z } from 'zod';

import {
	accountAddressSchema,
	API_PATHS,
	type AccountAddress,
	type AccountEmailRequest,
	type EmailChangeConfirmRequest,
	type EmailChangeRequest,
	type PasswordChangeRequest,
	type PasswordResetRequest,
	type ReauthenticateRequest,
	type SignInRequest,
	type SignUpRequest,
} from '@archeion/shared';

import { requestJson, type ApiResult } from '@/api/client';

// 202 and 204 answer with no body.
const noContentSchema = z.null();

// Answered the same whether the address has an account: the email says the rest.
export function signUp(request: SignUpRequest): Promise<ApiResult<null>> {
	return requestJson({ method: 'POST', path: API_PATHS.signUp, schema: noContentSchema, body: request });
}

// The session is the cookie the answer sets: the next `getMe` is the person's.
export function signIn(request: SignInRequest): Promise<ApiResult<null>> {
	return requestJson({ method: 'POST', path: API_PATHS.signIn, schema: noContentSchema, body: request });
}

export function confirmEmail(token: string): Promise<ApiResult<AccountAddress>> {
	return requestJson({
		method: 'POST',
		path: API_PATHS.emailVerification,
		schema: accountAddressSchema,
		body: { token },
	});
}

export function requestPasswordReset(request: AccountEmailRequest): Promise<ApiResult<null>> {
	return requestJson({ method: 'POST', path: API_PATHS.passwordResetRequest, schema: noContentSchema, body: request });
}

// Every session of the account ends, this one too.
export function resetPassword(request: PasswordResetRequest): Promise<ApiResult<AccountAddress>> {
	return requestJson({ method: 'POST', path: API_PATHS.passwordReset, schema: accountAddressSchema, body: request });
}

export function confirmEmailChange(request: EmailChangeConfirmRequest): Promise<ApiResult<AccountAddress>> {
	return requestJson({
		method: 'POST',
		path: API_PATHS.emailChangeConfirm,
		schema: accountAddressSchema,
		body: request,
	});
}

export function reauthenticate(request: ReauthenticateRequest): Promise<ApiResult<null>> {
	return requestJson({ method: 'POST', path: API_PATHS.reauthenticate, schema: noContentSchema, body: request });
}

// The other sessions end; this one stays.
export function changePassword(request: PasswordChangeRequest): Promise<ApiResult<null>> {
	return requestJson({ method: 'PUT', path: API_PATHS.mePassword, schema: noContentSchema, body: request });
}

// The new address gets a link; the account moves only once it is opened.
export function requestEmailChange(request: EmailChangeRequest): Promise<ApiResult<null>> {
	return requestJson({ method: 'POST', path: API_PATHS.meEmail, schema: noContentSchema, body: request });
}
