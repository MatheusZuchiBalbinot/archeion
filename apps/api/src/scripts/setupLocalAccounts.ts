import { loadConfig } from '../config';
import { NODE_ENV } from '../constants/archeion';
import { createDatabase, createPool } from '../infrastructure/database/database';
import { createLocalAccounts } from '../infrastructure/database/drizzleLocalAccounts';
import { createArgon2PasswordHasher } from '../infrastructure/security/argon2PasswordHasher';
import { LOCAL_ACCOUNT_EMAILS, LOCAL_PASSWORD } from '../infrastructure/seed/localAccounts';

/**
 * `pnpm local:accounts`, part of `pnpm local:setup`: the people of the local stack, already
 * confirmed, all with the local password. Run again, it puts the password back and keeps the drives.
 * Refused in production, where accounts open only through the link sent to their address.
 */
async function setupLocalAccounts(): Promise<void> {
	const config = loadConfig(process.env);

	if (config.nodeEnv === NODE_ENV.production) {
		throw new Error('Local accounts are never made in production');
	}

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

try {
	await setupLocalAccounts();
} catch (error) {
	process.stderr.write(
		`As contas locais não foram criadas: ${error instanceof Error ? error.message : String(error)}\n`,
	);
	process.exitCode = 1;
}
