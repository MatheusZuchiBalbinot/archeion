import { defineConfig, devices } from '@playwright/test';

const WEB_URL = 'http://localhost:5173';
const DEV_SERVER = {
	command: 'pnpm --dir ../.. dev:apps',
	url: `${WEB_URL}/api/health`,
	reuseExistingServer: true,
	timeout: 60_000,
};

// End-to-end in a real browser, against the local stack: `docker compose up -d` and
// `pnpm local:setup` first; the dev servers start here when they are not running yet. One
// worker: the tests share the local accounts, their rate limits included.
export default defineConfig({
	testDir: './e2e',
	testMatch: '**/*.e2e.ts',
	workers: 1,
	// Every test makes the folder or the account it works in, so the CI's shards split the tests
	// themselves, not whole files: one file holds most of them.
	fullyParallel: true,
	// A stray `test.only` would quietly skip the rest in CI.
	forbidOnly: process.env['CI'] !== undefined,
	// pt-BR, the app's reference language: the tests read its texts.
	use: { baseURL: WEB_URL, locale: 'pt-BR', trace: 'retain-on-failure' },
	projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
	// E2E_EXTERNAL_SERVER: the dev servers already run outside (as when the tests run in the
	// Playwright container, which has no pnpm).
	webServer: process.env['E2E_EXTERNAL_SERVER'] === undefined ? DEV_SERVER : undefined,
});
