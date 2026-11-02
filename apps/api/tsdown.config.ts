import { defineConfig } from 'tsdown';

// @archeion/shared is a devDependency on purpose: it is TypeScript source, so it is
// bundled here, and the production install (`pnpm deploy --prod`) leaves it out.
// Three entries: the API, the worker that runs the background tasks, and the migration runner the
// deploy calls before switching versions.
export default defineConfig({
	entry: { main: 'src/main.ts', worker: 'src/worker.ts', migrate: 'src/infrastructure/database/migrate.ts' },
	format: 'esm',
	platform: 'node',
	target: 'node24',
	outDir: 'dist',
});
