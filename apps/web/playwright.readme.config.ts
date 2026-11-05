import { defineConfig, devices } from '@playwright/test';

const WEB_URL = 'http://localhost:5173';
const SCREEN = { width: 1440, height: 900 };

// The README's screenshots, written into docs/screenshots: the local stack with the seed
// (`pnpm local:reset && pnpm local:seed`) and the app running (`pnpm dev`), then
// `pnpm readme:screenshots`.
export default defineConfig({
	testDir: './e2e/readme',
	testMatch: '**/*.shots.ts',
	workers: 1,
	timeout: 180_000,
	use: { baseURL: WEB_URL, locale: 'pt-BR', viewport: SCREEN, deviceScaleFactor: 1 },
	projects: [
		{ name: 'light', use: { ...devices['Desktop Chrome'], viewport: SCREEN, colorScheme: 'light' } },
		{ name: 'dark', use: { ...devices['Desktop Chrome'], viewport: SCREEN, colorScheme: 'dark' } },
	],
});
