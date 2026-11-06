import { describe, expect, it } from 'vitest';

import { SignInFailedError } from '../../application/auth/identityProvider';
import { identityOf } from './openIdConnectProvider';

const SUBJECT = 'CiQwOGE4Njg0Yi1kYjg4LTRiNzMtOTBhOS0zY2QxNjYxZjU0NjYSBWxvY2Fs';
const EMAIL = 'ana@example.com';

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
