import { expect, test, type Page } from '@playwright/test';

// Ana's drive from the seed (deploy/local/dex.yaml).
const EMAIL = 'ana@example.com';
const PASSWORD = 'password';
// The seed dates files from today; a fixed clock keeps "3 days ago" the same from one run to the next.
const FIXED_NOW = new Date('2026-11-04T18:00:00-03:00');
const SETTLE_MS = 800;
const OUT_DIR = '../../showcase/screenshots';
const SCREEN = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };

async function shot(page: Page, name: string): Promise<void> {
	const size = page.viewportSize();

	// A pointer left over a control would draw its hover.
	await page.mouse.move((size?.width ?? 1) - 1, (size?.height ?? 1) - 1);
	await page.waitForLoadState('networkidle');
	await page.waitForTimeout(SETTLE_MS);
	await page.screenshot({ path: `${OUT_DIR}/${name}.png` });
}

async function rowAction(page: Page, itemName: string, action: string): Promise<void> {
	const trigger = page.getByRole('button', { name: `Ações de ${itemName}`, exact: true }).first();

	await trigger.click();
	await page
		.locator(`#${(await trigger.getAttribute('aria-controls')) ?? 'none'}`)
		.getByRole('button', { name: action, exact: true })
		.click();
}

// Every shot only looks: dialogs open and close again, nothing is created, renamed or deleted, so the
// seed stays as the README's and the visual comparison's shots expect it.
test('the showcase screenshots', async ({ page }) => {
	await page.clock.setFixedTime(FIXED_NOW);
	// Opening a file is recorded as an event: the shots should not change the drive.
	await page.route('**/api/files/*/access', (route) => route.fulfill({ status: 204 }));

	await page.goto('/sign-in');
	await shot(page, '01-sign-in');
	await page.getByRole('link', { name: 'Entrar' }).click();
	await page.locator('input[name="login"]').fill(EMAIL);
	await page.locator('input[name="password"]').fill(PASSWORD);
	await page.locator('button[type="submit"]').click();
	await expect(page.getByRole('heading', { level: 1, name: 'Meus arquivos' })).toBeVisible();
	await shot(page, '02-my-files');

	await page.emulateMedia({ colorScheme: 'dark' });
	await shot(page, '03-my-files-dark');
	await page.emulateMedia({ colorScheme: 'light' });

	await page.getByRole('button', { name: 'Novo', exact: true }).click();
	await shot(page, '04-new-menu');
	await page.keyboard.press('Escape');

	await page.getByRole('link', { name: 'Trabalho', exact: true }).first().click();
	await page.getByRole('button', { name: 'Ver em grade' }).click();
	await shot(page, '05-folder-grid');
	await page.getByRole('button', { name: 'Ver em lista' }).click();

	await page.goto('/starred');
	await rowAction(page, 'Contrato de aluguel.pdf', 'Detalhes');
	await shot(page, '06-details');
	// Closed again: the panel stays open from page to page, a preference of the browser.
	await page.getByRole('button', { name: /detalhes/i, pressed: true }).click();

	await page.goto('/recent');
	await page.getByRole('row').filter({ hasText: 'Contrato de aluguel.pdf' }).getByRole('rowheader').getByRole('button').first().click();
	await expect(page.getByRole('dialog')).toBeVisible();
	await shot(page, '07-preview-pdf');
	await page.keyboard.press('Escape');

	await page.getByRole('row').filter({ hasText: 'Roteiro Lisboa 2025.md' }).getByRole('rowheader').getByRole('button').first().click();
	await expect(page.getByRole('dialog')).toBeVisible();
	await page.emulateMedia({ colorScheme: 'dark' });
	await shot(page, '08-preview-markdown-dark');
	await page.emulateMedia({ colorScheme: 'light' });
	await page.keyboard.press('Escape');

	await page.keyboard.press('Control+k');
	await page.getByRole('textbox', { name: 'Página, ação ou nome' }).fill('contr');
	await shot(page, '09-command-palette');
	await page.keyboard.press('Escape');

	await page.goto('/search?q=nota');
	await shot(page, '10-search');

	await page.goto('/shared');
	await shot(page, '11-shared');
	await rowAction(page, 'Currículo - Ana Souza.pdf', 'Compartilhar');
	await expect(page.getByRole('dialog')).toBeVisible();
	await shot(page, '12-share-dialog');
	await page.keyboard.press('Escape');

	await page.goto('/photos');
	await shot(page, '13-photos');

	const collections = (await (await page.request.get('/api/collections')).json()) as { items: Array<{ id: string }> };
	const album = collections.items[0];

	if (album !== undefined) {
		await page.goto(`/collections/${album.id}`);
		await page.getByRole('button', { name: 'Ver em grade' }).click();
		await shot(page, '14-collection');
		await page.getByRole('button', { name: 'Ver em lista' }).click();
	}

	await page.goto('/documents');
	await shot(page, '15-documents');

	await page.goto('/storage');
	await shot(page, '16-storage');

	await page.goto('/activity');
	await shot(page, '17-activity');

	await page.goto('/');
	await rowAction(page, 'Trabalho', 'Voltar no tempo');
	await shot(page, '18-rewind');
	await page.keyboard.press('Escape');

	await page.goto('/rules');
	await shot(page, '19-rules');

	await page.goto('/trash');
	await shot(page, '20-trash');

	await page.goto('/account');
	await shot(page, '21-account');

	await page.setViewportSize(PHONE);
	await page.goto('/');
	await shot(page, '22-phone');
	await page.getByRole('button', { name: 'Abrir o menu', exact: true }).click();
	await page.emulateMedia({ colorScheme: 'dark' });
	await shot(page, '23-phone-drawer-dark');
	await page.emulateMedia({ colorScheme: 'light' });
	await page.setViewportSize(SCREEN);
});
