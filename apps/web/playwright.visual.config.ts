import { defineConfig, devices } from '@playwright/test';

const WEB_URL = 'http://localhost:5173';
// Compared against shots of the same mode: the dev server and the build order their sheets apart.
const MODE = process.env['VISUAL_MODE'] ?? 'dev';
// Below what a real change of style draws (a border, a colour, a spacing), above what a list still
// settling may leave at the edge of the sidebar.
const MAX_DIFF_PIXELS = 150;

// Screenshots of the app's pages in both themes, compared with shots taken before a change on the
// same machine. Not a CI check: the shots depend on the local seed (`pnpm local:reset && pnpm
// local:seed`) and stay out of git. `pnpm test:visual --update-snapshots` takes the reference; the
// app runs outside (`pnpm dev`, or `vite preview` on port 5173 with the API and the worker).
export default defineConfig({
	testDir: './e2e/visual',
	testMatch: '**/*.visual.ts',
	workers: 1,
	timeout: 180_000,
	snapshotPathTemplate: `./e2e/visual/__screenshots__/${MODE}/{projectName}/{arg}{ext}`,
	expect: { toHaveScreenshot: { animations: 'disabled', caret: 'hide', maxDiffPixels: MAX_DIFF_PIXELS } },
	use: { baseURL: WEB_URL, locale: 'pt-BR' },
	projects: [
		{ name: 'dark', use: { ...devices['Desktop Chrome'], colorScheme: 'dark' } },
		{ name: 'light', use: { ...devices['Desktop Chrome'], colorScheme: 'light' } },
	],
});
