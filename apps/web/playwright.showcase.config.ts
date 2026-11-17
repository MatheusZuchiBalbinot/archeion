import { defineConfig, devices } from '@playwright/test';

const WEB_URL = 'http://localhost:5173';
const SCREEN = { width: 1440, height: 900 };

// The showcase's screenshots, written into showcase/screenshots: the local stack with the seed
// (`pnpm local:reset && pnpm local:seed`) and the app running (`pnpm dev`), then
// `pnpm showcase:screenshots`. One run, in light: the spec switches to dark or to a phone where a
// screen is worth seeing that way.
export default defineConfig({
	testDir: './e2e/showcase',
	testMatch: '**/*.shots.ts',
	workers: 1,
	timeout: 300_000,
	use: {
		...devices['Desktop Chrome'],
		actionTimeout: 10_000,
		navigationTimeout: 20_000,
		baseURL: WEB_URL,
		locale: 'pt-BR',
		viewport: SCREEN,
		deviceScaleFactor: 1,
		colorScheme: 'light',
	},
});
