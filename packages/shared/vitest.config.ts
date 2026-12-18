import { defineConfig } from 'vitest/config';

export default defineConfig({
	test: {
		// Only with --coverage (the CI's run), as in the API and the web.
		coverage: {
			include: ['src/**'],
			exclude: ['src/test/**'],
			reporter: ['text-summary', 'json-summary'],
		},
	},
});
