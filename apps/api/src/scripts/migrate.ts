import { z } from 'zod';

import { MIGRATIONS_FOLDER, runMigrations } from '../infrastructure/database/migrator';

// Migrations run as the role that owns the schema, never as the API's role.
const migrationEnvSchema = z.object({ MIGRATION_DATABASE_URL: z.url() });

try {
	const env = migrationEnvSchema.parse(process.env);

	await runMigrations(env.MIGRATION_DATABASE_URL, MIGRATIONS_FOLDER);
	process.stdout.write('Migrations applied\n');
} catch (error) {
	process.stderr.write(`Migrations failed: ${String(error)}\n`);
	process.exitCode = 1;
}
