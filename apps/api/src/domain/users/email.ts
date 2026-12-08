/**
 * The address as the account keeps it: trimmed and in lower case, so `Ana@Example.com ` and
 * `ana@example.com` are one account. The local part is case-sensitive by the letter of RFC 5321,
 * but no provider people use treats it so, and two accounts that differ only in case would be a trap.
 */
export function normalizeEmail(email: string): string {
	return email.trim().toLowerCase();
}
