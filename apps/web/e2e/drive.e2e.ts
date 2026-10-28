import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// The local Dex users (deploy/local/dex.yaml).
const EMAIL = 'ana@example.com';
const PASSWORD = 'password';
const PDF = Buffer.from('%PDF-1.7\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n');
const DIALOG_TAB_PRESSES = 8;

// The local database keeps what earlier runs made: every name carries this run's mark.
function unique(name: string): string {
	return `${name} ${Date.now().toString(36)}`;
}

async function signIn(page: Page): Promise<void> {
	await page.goto('/');
	await page.getByRole('link', { name: 'Entrar' }).click();
	await page.locator('input[name="login"]').fill(EMAIL);
	await page.locator('input[name="password"]').fill(PASSWORD);
	await page.locator('button[type="submit"]').click();
	await expect(page.getByRole('heading', { level: 1, name: 'Meus arquivos' })).toBeVisible();
}

// Exact, and inside the dialog: "Nome" alone also matches every "Renomear …" button.
function nameField(page: Page): ReturnType<Page['getByRole']> {
	return page.getByRole('dialog').getByRole('textbox', { name: 'Nome', exact: true });
}

async function createFolder(page: Page, name: string): Promise<void> {
	await page.getByRole('button', { name: 'Nova pasta' }).click();
	await nameField(page).fill(name);
	await page.getByRole('button', { name: 'Criar' }).click();
	await expect(page.getByRole('link', { name, exact: true })).toBeVisible();
}

async function uploadPdf(page: Page, name: string): Promise<void> {
	await page.locator('input[type="file"]').setInputFiles({ name, mimeType: 'application/pdf', buffer: PDF });
	await expect(page.getByText(`“${name}” enviado.`)).toBeAttached();
	await expect(page.locator('.folder-list').getByText(name, { exact: true })).toBeVisible();
}

function isFocusInDialogOrBrowser(): boolean {
	const element = document.activeElement;

	return element === null || element === document.body || element.closest('dialog') !== null;
}

test.beforeEach(async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await signIn(page);
});

test('has no accessibility violations in a real browser, colour contrast included', async ({ page }) => {
	await createFolder(page, unique('Acessível'));

	const results = await new AxeBuilder({ page }).analyze();

	expect(results.violations).toEqual([]);
});

test('reads the folder path to a screen reader without its separators', async ({ page }) => {
	const name = unique('Caminho');

	await createFolder(page, name);
	await page.getByRole('link', { name, exact: true }).click();

	const folderPath = page.getByRole('navigation', { name: 'Caminho da pasta' });

	await expect(folderPath.getByRole('link', { name: 'Meus arquivos' })).toBeVisible();
	// The tree a screen reader gets: the "/" drawn between the items must not be in it.
	expect(await folderPath.ariaSnapshot()).not.toMatch(/text: \//);
});

test('fits a 320 px wide screen without scrolling sideways', async ({ page }) => {
	await uploadPdf(page, `${unique('estreito')}.pdf`);
	// 320 CSS px: the width WCAG 1.4.10 asks content to reflow into (1280 px at 400% zoom).
	await page.setViewportSize({ width: 320, height: 640 });

	const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

	expect(overflow).toBe(0);
});

test('works from the keyboard: the dialog takes focus, keeps it, closes on Escape and gives it back', async ({ page }) => {
	const opener = page.getByRole('button', { name: 'Nova pasta' });
	const name = unique('Pelo teclado');

	await opener.focus();
	await page.keyboard.press('Enter');
	await expect(nameField(page)).toBeFocused();

	for (let press = 0; press < DIALOG_TAB_PRESSES; press += 1) {
		await page.keyboard.press('Tab');

		// The native modal dialog cycles through its own controls and the browser's interface (the
		// body, here); it never reaches the page behind it.
		expect(await page.evaluate(isFocusInDialogOrBrowser)).toBe(true);
	}

	await page.keyboard.press('Escape');
	await expect(page.getByRole('dialog')).toBeHidden();
	await expect(opener).toBeFocused();

	await page.keyboard.press('Enter');
	await page.keyboard.type(name);
	await page.keyboard.press('Enter');
	await expect(page.getByRole('link', { name, exact: true })).toBeVisible();
	await expect(opener).toBeFocused();
});

test('uploads a file straight to storage and downloads it under its own name', async ({ page }) => {
	const name = `${unique('relatório')}.pdf`;

	await uploadPdf(page, name);

	const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: `Baixar ${name}` }).click()]);

	expect(download.suggestedFilename()).toBe(name);
});

test('a share link opens for someone signed out, and downloads the file', async ({ page, browser }) => {
	const name = `${unique('compartilhado')}.pdf`;

	await uploadPdf(page, name);
	await page.getByRole('button', { name: `Compartilhar ${name}` }).click();
	await page.getByRole('button', { name: 'Criar link' }).click();

	const shareUrl = await page.getByLabel('Novo link').inputValue();
	const stranger = await browser.newContext();
	const strangerPage = await stranger.newPage();

	await strangerPage.goto(shareUrl);
	await expect(strangerPage.getByRole('heading', { level: 1, name })).toBeVisible();

	const [download] = await Promise.all([strangerPage.waitForEvent('download'), strangerPage.getByRole('button', { name: 'Baixar' }).click()]);

	expect(download.suggestedFilename()).toBe(name);
	await stranger.close();
});

test('restores from the trash through the conflict dialog', async ({ page }) => {
	const name = unique('Conflito');

	await createFolder(page, name);
	await page.getByRole('button', { name: `Mandar ${name} para a lixeira` }).click();
	await expect(page.getByText(`“${name}” foi para a lixeira.`)).toBeVisible();
	await createFolder(page, name);
	await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Lixeira' }).click();
	await page.getByRole('button', { name: `Restaurar ${name}` }).click();

	const dialog = page.getByRole('dialog', { name: 'Nome já usado' });

	await expect(dialog).toBeVisible();
	await expect(dialog.getByRole('button', { name: 'Renomear' })).toBeVisible();
	expect((await new AxeBuilder({ page }).include('dialog').analyze()).violations).toEqual([]);
	await dialog.getByRole('button', { name: 'Renomear' }).click();
	await expect(page.getByText('1 item restaurado.')).toBeVisible();
	await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Meus arquivos' }).click();
	await expect(page.getByRole('link', { name: `${name} (2)`, exact: true })).toBeVisible();
});
