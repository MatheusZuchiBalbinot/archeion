// The web routes the API names: where an emailed link lands, and where a final action sends the
// person to type the password again.
export const WEB_ROUTES = {
	home: '/',
	signIn: '/sign-in',
	signUp: '/sign-up',
	verifyEmail: '/verify-email',
	forgotPassword: '/forgot-password',
	resetPassword: '/reset-password',
	confirmEmail: '/confirm-email',
	confirmPassword: '/confirm-password',
	account: '/account',
	// The public page of a share link; the token is the only thing in the path.
	sharedFile: '/s/:token',
} as const;

// The token of an emailed link rides in the address's fragment (`#token=…`): a browser never sends
// it to a server, so it stays out of every access log and Referer on the way.
export const ACCOUNT_LINK_TOKEN_PARAM = 'token';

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
