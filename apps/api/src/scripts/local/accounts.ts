import type { Config } from '../../config';
import { createDatabase, createPool } from '../../infrastructure/database/database';
import { createLocalAccounts } from '../../infrastructure/database/drizzleLocalAccounts';
import { createArgon2PasswordHasher } from '../../infrastructure/security/argon2PasswordHasher';
import { LOCAL_ACCOUNT_EMAILS, LOCAL_PASSWORD } from '../../infrastructure/seed/localAccounts';

/**
 * The people of the local stack, already confirmed, all with the local password. Run again, it puts the password back
 * and keeps the drives.
 */
export async function ensureLocalAccounts(config: Config): Promise<void> {
	const pool = createPool(config.databaseUrl);

	try {
		const accounts = createLocalAccounts(createDatabase(pool));
		const passwordHash = await createArgon2PasswordHasher().hash(LOCAL_PASSWORD);

		for (const email of Object.values(LOCAL_ACCOUNT_EMAILS)) {
			await accounts.ensure(email, passwordHash);
		}

		process.stdout.write(
			`Contas locais prontas (${Object.values(LOCAL_ACCOUNT_EMAILS).join(', ')}), com a senha ${LOCAL_PASSWORD}.\n`,
		);
	} finally {
		await pool.end();
	}
}
