// The people of the local stack, all with the same password: Ana has the drive of `pnpm local:seed`,
// Bruno a small one, and the end-to-end tests sign in as their own account, apart.
export const LOCAL_ACCOUNT_EMAILS = {
	ana: 'ana@example.com',
	bruno: 'bruno@example.com',
	e2e: 'e2e@example.com',
} as const;

// Long enough for the password rules, and in no list of common ones; only ever on this machine.
export const LOCAL_PASSWORD = 'archeion-local';
