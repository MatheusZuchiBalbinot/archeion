import { expect, type Page } from '@playwright/test';

// The accounts `pnpm local:setup` makes, already confirmed, all with this password.
export const LOCAL_PASSWORD = 'archeion-local';
// Ana's drive comes from the seed, for trying the app and for the screenshots.
export const ANA_EMAIL = 'ana@example.com';
// The tests' own account: what a run leaves behind never lands in Ana's drive.
export const E2E_EMAIL = 'e2e@example.com';

/**
 * Signs in through the form, as a person would, and waits for the drive.
 */
export async function signIn(page: Page, email: string, password: string = LOCAL_PASSWORD): Promise<void> {
	await page.goto('/sign-in');
	await page.getByLabel('E-mail', { exact: true }).fill(email);
	await page.getByLabel('Senha', { exact: true }).fill(password);
	await page.getByRole('button', { name: 'Entrar', exact: true }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Meus arquivos' })).toBeVisible();
}
