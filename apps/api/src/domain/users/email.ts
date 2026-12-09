/**
 * Trimmed and in lower case, so `Ana@Example.com ` and `ana@example.com` are one account. RFC 5321 makes the local part
 * case-sensitive, but no provider people use treats it so, and two accounts differing only in case would be a trap.
 */
export function normalizeEmail(email: string): string {
	return email.trim().toLowerCase();
}
