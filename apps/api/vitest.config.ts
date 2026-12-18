import { defineConfig } from 'vitest/config';

export default defineConfig({
	test: {
		// One Postgres container for the whole run; each test file gets its own database cloned from it.
		globalSetup: ['./src/test/globalSetup.ts'],
		// Every test file: a transaction inside another fails the test.
		setupFiles: ['./src/test/refuseNestedTransactions.ts'],
		// Pulling the image and starting the container can take a while on the first run.
		hookTimeout: 120_000,
		// A test that uploads and reads PDFs and Word files against the real database and storage can
		// pass five seconds while the web's tests run beside it (`pnpm test`, on a laptop).
		testTimeout: 15_000,
		// Only with --coverage (the CI's run): a few points under what the suite reaches, so a drop
		// fails the build and the noise of a refactor does not.
		coverage: {
			include: ['src/**'],
			exclude: ['src/test/**'],
			reporter: ['text-summary', 'json-summary'],
			thresholds: { statements: 88, branches: 78, functions: 90, lines: 88 },
		},
	},
});
