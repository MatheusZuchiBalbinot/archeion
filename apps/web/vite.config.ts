import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// `pnpm dev` at the root starts the API here; the proxy keeps app and API on one origin, as in production.
const API_DEV_SERVER = 'http://127.0.0.1:3000';
const sourceDir = fileURLToPath(new URL('./src', import.meta.url));
const TEST_TIMEOUT_MS = 15_000;

export default defineConfig({
	plugins: [react()],
	resolve: { alias: { '@': sourceDir } },
	server: { proxy: { '/api': API_DEV_SERVER } },
	test: {
		environment: 'jsdom',
		setupFiles: ['./src/test/setup.ts'],
		restoreMocks: true,
		unstubGlobals: true,
		// A test that opens a page loaded on demand transforms that page's packages (hundreds of small
		// modules for the previews) inside its own time on a cold run, beside the API's suites: the
		// default 5 s cut such a test short. Each query still waits 5 s at most (setup.ts).
		testTimeout: TEST_TIMEOUT_MS,
		// The app's stylesheets, read as text by the test that guards their tokens; left out, Vitest
		// would hand them over empty.
		css: { include: [/styles\/[^/]+\.css/] },
	},
});
