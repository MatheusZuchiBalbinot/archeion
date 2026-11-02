import { z } from 'zod';

export type SignInError = z.infer<typeof signInErrorSchema>;

// The web routes the API redirects to after the sign-in round trip.
export const WEB_ROUTES = {
	home: '/',
	signIn: '/sign-in',
	// The public page of a share link; the token is the only thing in the path.
	sharedFile: '/s/:token',
} as const;

// The sign-in page reads this query parameter to tell why the person is back there.
export const SIGN_IN_ERROR_PARAM = 'error';

export const signInErrorSchema = z.enum(['sign_in_failed']);
