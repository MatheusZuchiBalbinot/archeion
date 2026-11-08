import { z } from 'zod';

import { API_PATHS } from './apiPaths';

export type SignInError = z.infer<typeof signInErrorSchema>;

// The web routes the API redirects to after the sign-in round trip.
export const WEB_ROUTES = {
	home: '/',
	signIn: '/sign-in',
	// Where confirming who one is (signing in again for a final action) comes back to.
	account: '/account',
	// The public page of a share link; the token is the only thing in the path.
	sharedFile: '/s/:token',
} as const;

// Asks the sign-in to make the provider ask for the password again, for an action that needs a
// recent sign-in.
export const REAUTHENTICATE_PARAM = 'reauthenticate';
export const REAUTHENTICATE_VALUE = 'true';
export const REAUTHENTICATION_PATH = `${API_PATHS.signIn}?${REAUTHENTICATE_PARAM}=${REAUTHENTICATE_VALUE}`;

// Where to go back after signing in: the page that sent the person to sign in.
export const RETURN_TO_PARAM = 'next';

// A path of the web app, kept short; anything longer is not one of its pages.
const MAX_RETURN_PATH_LENGTH = 512;
// One slash, then not another nor a backslash: "//host" and "/\host" are other sites to a browser.
const SAME_SITE_PATH = /^\/(?![/\\])/;
// Characters a browser drops or reads as a slash, which could turn a path into another site.
const UNSAFE_PATH_CHARACTERS = /[\\\s]/;

/**
 * The path to return to after signing in, or null when the value is not a page of this app: only
 * a path on the same site, never another site's address (an open redirect) nor the API's.
 */
export function safeReturnPath(value: string | null | undefined): string | null {
	const isSafe =
		typeof value === 'string' &&
		value.length <= MAX_RETURN_PATH_LENGTH &&
		SAME_SITE_PATH.test(value) &&
		!UNSAFE_PATH_CHARACTERS.test(value) &&
		!value.startsWith('/api');

	return isSafe ? value : null;
}

// The sign-in page reads this query parameter to tell why the person is back there.
export const SIGN_IN_ERROR_PARAM = 'error';

export const signInErrorSchema = z.enum(['sign_in_failed']);
