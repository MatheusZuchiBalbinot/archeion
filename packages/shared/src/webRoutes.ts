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

// The sign-in page reads this query parameter to tell why the person is back there.
export const SIGN_IN_ERROR_PARAM = 'error';

export const signInErrorSchema = z.enum(['sign_in_failed']);
