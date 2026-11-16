import type { User } from './user';

// The shared demonstration account. No provider gives a subject with a colon (Cognito's are UUIDs,
// Dex's base64), and nobody can verify an address under `.invalid` (RFC 2606): no real sign-in
// reaches this account, and one that took the address would only be held back as the demo is.
export const DEMO_IDENTITY = { subject: 'archeion:demo', email: 'demo@archeion.invalid' } as const;

/**
 * Whether the account is the shared demonstration. By the email, the one thing a session's user
 * carries that tells it apart; the identity above keeps it from naming anyone else.
 */
export function isDemoAccount(user: User): boolean {
	return user.email === DEMO_IDENTITY.email;
}
