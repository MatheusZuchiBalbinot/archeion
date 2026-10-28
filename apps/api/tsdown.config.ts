import { defineConfig } from 'tsdown';

// @archeion/shared is a devDependency on purpose: it is TypeScript source, so it is
// bundled here, and the production install (`pnpm deploy --prod`) leaves it out.
export default defineConfig({
	entry: ['src/main.ts'],
	format: 'esm',
	platform: 'node',
	target: 'node24',
	outDir: 'dist',
});
