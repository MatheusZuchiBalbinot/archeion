import { defineConfig } from 'tsdown';

// @archeion/shared is a devDependency on purpose: it is TypeScript source, so it is
// bundled here, and the production install (`pnpm deploy --prod`) leaves it out.
// The API, the worker that runs the background tasks, the migration runner the deploy calls before switching
// versions, the reset of the shared demonstration a schedule calls, and the local setup the containers of deploy/demo
// run (it refuses production).
export default defineConfig({
	entry: {
		main: 'src/main.ts',
		worker: 'src/worker.ts',
		migrate: 'src/scripts/migrate.ts',
		resetDemo: 'src/scripts/resetDemo.ts',
		setupLocal: 'src/scripts/setupLocal.ts',
	},
	format: 'esm',
	platform: 'node',
	target: 'node24',
	outDir: 'dist',
});
