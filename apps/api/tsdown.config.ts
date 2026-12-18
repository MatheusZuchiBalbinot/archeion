import { defineConfig } from 'tsdown';

// @archeion/shared is a devDependency on purpose: it is TypeScript source, so it is
// bundled here, and the production install (`pnpm deploy --prod`) leaves it out.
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
