import { defineConfig } from 'vitest/config';

export default defineConfig({
	test: {
		// One Postgres container for the whole run; each test file gets its own database cloned from it.
		globalSetup: ['./src/test/globalSetup.ts'],
		// Pulling the image and starting the container can take a while on the first run.
		hookTimeout: 120_000,
	},
});
