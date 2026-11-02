import { expect, test, type Page } from '@playwright/test';

// Ana's drive from the seed (deploy/local/dex.yaml).
const EMAIL = 'ana@example.com';
const PASSWORD = 'password';
// Relative dates ("9 hours ago") would change from one run to the next.
const FIXED_NOW = new Date('2026-11-02T18:00:00-03:00');
// Long enough for a page's late requests and the skeletons' reveal delay.
const SETTLE_MS = 600;
const NARROW_SCREEN = { width: 390, height: 844 };
const VIEWS = [
	'/recent',
	'/starred',
	'/shared',
	'/search?q=relat',
	'/storage',
	'/activity',
	'/photos',
	'/rules',
	'/documents',
	'/trash',
	'/assistant',
];
// A token no link has: the public pages show their "unavailable" state, which changes nothing.
const UNKNOWN_TOKEN = 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
const PUBLIC_PAGES = [`/s/${UNKNOWN_TOKEN}`, `/u/${UNKNOWN_TOKEN}`, `/a/${UNKNOWN_TOKEN}`];

async function shot(page: Page, name: string): Promise<void> {
	const size = page.viewportSize();

	// A pointer left over a control would draw its hover.
	await page.mouse.move((size?.width ?? 1) - 1, (size?.height ?? 1) - 1);
	await page.waitForLoadState('networkidle');
	await page.waitForTimeout(SETTLE_MS);
	await expect.soft(page).toHaveScreenshot(`${name}.png`, { fullPage: true });
}

// A dialog alone: the page behind it may have scrolled to the row that opened it.
async function dialogShot(page: Page, name: string): Promise<void> {
	await page.waitForLoadState('networkidle');
	await page.waitForTimeout(SETTLE_MS);
	await expect.soft(page.getByRole('dialog')).toHaveScreenshot(`${name}.png`);
}

function routeName(route: string): string {
	return route.replace(/[^a-z]/g, '');
}

test('the pages look as they did', async ({ page }) => {
	await page.clock.setFixedTime(FIXED_NOW);
	// Opening a file is recorded as an event, which would grow the activity page from run to run.
	await page.route('**/api/files/*/access', (route) => route.fulfill({ status: 204 }));

	for (const route of PUBLIC_PAGES) {
		await page.goto(route);
		await shot(page, `00-public-${routeName(route).slice(0, 1)}`);
	}

	await page.goto('/');
	await shot(page, '01-sign-in');
	await page.getByRole('link', { name: 'Entrar' }).click();
	await page.locator('input[name="login"]').fill(EMAIL);
	await page.locator('input[name="password"]').fill(PASSWORD);
	await page.locator('button[type="submit"]').click();
	await expect(page.getByRole('heading', { level: 1, name: 'Meus arquivos' })).toBeVisible();
	await shot(page, '02-home');

	await page
		.getByRole('button', { name: /detalhes/i })
		.first()
		.click();
	await shot(page, '03-home-details');
	await page
		.getByRole('button', { name: /detalhes/i })
		.first()
		.click();

	await page
		.getByRole('button', { name: /^Ações de/ })
		.first()
		.click();
	await shot(page, '04-item-menu');
	await page.getByRole('button', { name: 'Compartilhar', exact: true }).click();
	await shot(page, '05-share-dialog');
	await page.keyboard.press('Escape');

	for (const [index, route] of VIEWS.entries()) {
		await page.goto(route);
		await shot(page, `${String(10 + index)}-${routeName(route)}`);
	}

	await page.goto('/');
	await page.getByRole('table').getByRole('rowheader').first().getByRole('link').click();
	await shot(page, '30-folder');

	await page.goto('/recent');
	await page.getByRole('row').filter({ hasText: /\.pdf/ }).first().getByRole('rowheader').getByRole('button').first().click();
	await dialogShot(page, '31-pdf-preview');
	await page.keyboard.press('Escape');

	await page.setViewportSize(NARROW_SCREEN);
	await page.goto('/');
	await shot(page, '40-narrow-home');
	await page.getByRole('button', { name: /menu/i }).first().click();
	await shot(page, '41-narrow-drawer');
});
