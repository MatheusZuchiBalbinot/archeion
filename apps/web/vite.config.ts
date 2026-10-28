import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// `pnpm dev` at the root starts the API here; the proxy keeps app and API on one origin, as in production.
const API_DEV_SERVER = 'http://127.0.0.1:3000';
const sourceDir = fileURLToPath(new URL('./src', import.meta.url));

export default defineConfig({
	plugins: [react()],
	resolve: { alias: { '@': sourceDir } },
	server: { proxy: { '/api': API_DEV_SERVER } },
	test: { environment: 'jsdom', setupFiles: ['./src/test/setup.ts'], restoreMocks: true, unstubGlobals: true },
});
