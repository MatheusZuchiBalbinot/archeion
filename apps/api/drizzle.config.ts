import { defineConfig } from 'drizzle-kit';

// `pnpm db:generate` writes the SQL of a schema change to drizzle/, to be reviewed and committed.
export default defineConfig({
	dialect: 'postgresql',
	schema: './src/infrastructure/database/schema.ts',
	out: './drizzle',
});
