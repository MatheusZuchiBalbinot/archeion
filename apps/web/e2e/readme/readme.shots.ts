import { expect, test, type Page } from '@playwright/test';

// Ana's drive from the seed (deploy/local/dex.yaml).
const EMAIL = 'ana@example.com';
const PASSWORD = 'password';
// The seed dates files from today; a fixed clock keeps "3 days ago" the same from one run to the next.
const FIXED_NOW = new Date('2026-11-04T18:00:00-03:00');
const SETTLE_MS = 800;
const OUT_DIR = '../../docs/screenshots';
const PHONE = { width: 390, height: 844 };

async function shot(page: Page, name: string, projectName: string): Promise<void> {
	const size = page.viewportSize();

	// A pointer left over a control would draw its hover.
	await page.mouse.move((size?.width ?? 1) - 1, (size?.height ?? 1) - 1);
	await page.waitForLoadState('networkidle');
	await page.waitForTimeout(SETTLE_MS);
	await page.screenshot({ path: `${OUT_DIR}/${name}-${projectName}.png` });
}

async function signIn(page: Page): Promise<void> {
	await page.goto('/');
	await page.getByRole('link', { name: 'Entrar' }).click();
	await page.locator('input[name="login"]').fill(EMAIL);
	await page.locator('input[name="password"]').fill(PASSWORD);
	await page.locator('button[type="submit"]').click();
	await expect(page.getByRole('heading', { level: 1, name: 'Meus arquivos' })).toBeVisible();
}

test('the README screenshots', async ({ page }, testInfo) => {
	const theme = testInfo.project.name;

	await page.clock.setFixedTime(FIXED_NOW);
	// Opening a file is recorded as an event: the shots should not change the drive.
	await page.route('**/api/files/*/access', (route) => route.fulfill({ status: 204 }));
	await signIn(page);
	await shot(page, 'drive', theme);

	await page.goto('/starred');
	await page.getByRole('button', { name: 'Ações de Contrato de aluguel.pdf' }).click();
	await page.getByRole('button', { name: 'Detalhes', exact: true }).click();
	await shot(page, 'details', theme);
	// Closed again: the panel stays open from page to page, a preference of the browser.
	await page.getByRole('button', { name: /detalhes/i, pressed: true }).click();

	await page.goto('/recent');
	await page.getByRole('row').filter({ hasText: 'Contrato de aluguel.pdf' }).getByRole('rowheader').getByRole('button').first().click();
	await shot(page, 'preview', theme);
	await page.keyboard.press('Escape');

	await page.goto('/documents');
	await shot(page, 'documents', theme);

	await page.goto('/storage');
	await shot(page, 'storage', theme);

	await page.goto('/photos');
	await shot(page, 'photos', theme);

	await page.goto('/');
	await page.getByRole('button', { name: 'Ações de Trabalho', exact: true }).click();
	await page.getByRole('button', { name: 'Voltar no tempo', exact: true }).click();
	await shot(page, 'rewind', theme);
	await page.keyboard.press('Escape');

	await page.setViewportSize(PHONE);
	await page.goto('/');
	await shot(page, 'phone', theme);
});
