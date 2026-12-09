import type { User } from './user';

// Nobody can confirm an address under `.invalid` (RFC 2606), so no sign-up owns it; with no password, no sign-in opens
// it either.
export const DEMO_EMAIL = 'demo@archeion.invalid';

/** By the email: the one thing a session's user carries that tells it apart. */
export function isDemoAccount(user: User): boolean {
	return user.email === DEMO_EMAIL;
}
