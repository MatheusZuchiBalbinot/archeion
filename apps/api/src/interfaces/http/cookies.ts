import type { CookieSerializeOptions } from '@fastify/cookie';

import { MS_PER_SECOND } from '@archeion/shared';

import { SESSION_MAX_AGE_SECONDS } from '../../application/auth/sessionPolicy';
import { SHARE_VISIT_QUIET_MS } from '../../application/shares/shareVisit';

// `__Host-`: the browser only accepts them over HTTPS (or localhost), for this exact host and
// path `/`, so neither a subdomain nor plain HTTP can plant or read them.
export const SESSION_COOKIE = '__Host-archeion_session';
export const SIGN_IN_COOKIE = '__Host-archeion_sign_in';
// A random id of a browser opening shared links, so one opening again soon takes no new access.
export const VISIT_COOKIE = '__Host-archeion_visit';

// Long enough to type a password at the provider.
const SIGN_IN_MAX_AGE_SECONDS = 10 * 60;

const HOST_COOKIE_BASE = { path: '/', httpOnly: true, secure: true } as const;

// Strict: the browser never sends the session along with a request started by another site.
export const SESSION_COOKIE_OPTIONS: CookieSerializeOptions = { ...HOST_COOKIE_BASE, sameSite: 'strict', maxAge: SESSION_MAX_AGE_SECONDS };

// Lax, not Strict: the provider's redirect back to the callback is a navigation from another
// site, and a Strict cookie would not come along with it.
export const SIGN_IN_COOKIE_OPTIONS: CookieSerializeOptions = { ...HOST_COOKIE_BASE, sameSite: 'lax', maxAge: SIGN_IN_MAX_AGE_SECONDS };

// Strict: the public page asks for the file from its own origin, and lasts as long as an access does.
export const VISIT_COOKIE_OPTIONS: CookieSerializeOptions = { ...HOST_COOKIE_BASE, sameSite: 'strict', maxAge: SHARE_VISIT_QUIET_MS / MS_PER_SECOND };

// Clearing a `__Host-` cookie needs the same attributes as setting it, or the browser ignores it.
export const CLEAR_COOKIE_OPTIONS: CookieSerializeOptions = HOST_COOKIE_BASE;
