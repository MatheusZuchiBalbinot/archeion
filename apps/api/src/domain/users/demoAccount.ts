import type { User } from './user';

// The shared demonstration account. Nobody can confirm an address under `.invalid` (RFC 2606), so
// no sign-up ever owns it; and the account has no password, so no sign-in opens it either.
export const DEMO_EMAIL = 'demo@archeion.invalid';

/**
 * Whether the account is the shared demonstration. By the email, the one thing a session's user
 * carries that tells it apart; the address above keeps it from naming anyone else.
 */
export function isDemoAccount(user: User): boolean {
	return user.email === DEMO_EMAIL;
}
