import AxeBuilder from '@axe-core/playwright';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { z } from 'zod';

import { signIn } from './localAccounts';

// Mailpit from compose.yaml: every account email of the local API lands in its inbox.
const MAILPIT_API = 'http://127.0.0.1:8025/api/v1';
// The API sends in the background, a moment after answering.
const MAIL_WAIT_MS = 15_000;
const PASSWORD = 'uma frase longa para o teste';
const NEW_PASSWORD = 'outra frase longa para o teste';
// The link of an account email: the token rides in the fragment.
const ACCOUNT_LINK = /https?:\/\/[^\s/]+\/[\w-]+#token=[\w-]+/;

const searchSchema = z.object({ messages: z.array(z.object({ ID: z.string() })) });
const messageSchema = z.object({ Text: z.string() });

// Each run's own addresses: the local database keeps the accounts of earlier runs until deleted.
function uniqueEmail(name: string): string {
	return `${name}-${Date.now().toString(36)}@example.com`;
}

async function messageIdsTo(request: APIRequestContext, email: string): Promise<ReadonlyArray<string>> {
	const response = await request.get(`${MAILPIT_API}/search`, { params: { query: `to:"${email}"` } });

	return searchSchema.parse(await response.json()).messages.map((message) => message.ID);
}

/**
 * The link in the newest email to the address, once there are `count` of them (newest first).
 */
async function linkSentTo(request: APIRequestContext, email: string, count: number): Promise<string> {
	await expect.poll(async () => (await messageIdsTo(request, email)).length, { timeout: MAIL_WAIT_MS }).toBe(count);

	const [newest] = await messageIdsTo(request, email);
	const message = messageSchema.parse(await (await request.get(`${MAILPIT_API}/message/${newest ?? ''}`)).json());
	const link = ACCOUNT_LINK.exec(message.Text)?.[0];

	expect(link).toBeDefined();

	return link ?? '';
}

async function expectNoAxeViolations(page: Page): Promise<void> {
	expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
}

// A page caught in its entrance animation measures half-faded colours: axe would read a button
// fading in as one without contrast.
test.beforeEach(async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
});

// Signs up and opens the account from the link, as a new person does; signed out at the end.
async function createAccount(page: Page, email: string): Promise<void> {
	await page.goto('/sign-up');
	await page.getByLabel('E-mail', { exact: true }).fill(email);
	await page.getByLabel('Senha', { exact: true }).fill(PASSWORD);
	await page.getByRole('button', { name: 'Criar a conta' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Confira seu e-mail' })).toBeVisible();

	const link = await linkSentTo(page.request, email, 1);

	expect(new URL(link).pathname).toBe('/verify-email');
	await page.goto(link);
	await page.getByRole('button', { name: 'Confirmar o endereço' }).click();
	await expect(page.getByText('E-mail confirmado: a conta está aberta.', { exact: false })).toBeVisible();
	await expect(page.getByLabel('E-mail', { exact: true })).toHaveValue(email);
}

// Leaves nothing behind: the account and everything in it go for good.
async function deleteAccount(page: Page, email: string): Promise<void> {
	await page.goto('/account');
	await page.getByRole('button', { name: 'Excluir a conta…' }).click();
	await page.getByLabel('Para confirmar, digite o seu e-mail').fill(email);
	await page.getByRole('button', { name: 'Excluir para sempre' }).click();
	await expect(
		page.getByRole('heading', { level: 1, name: 'Seus arquivos, organizados em um só lugar.' }),
	).toBeVisible();
}

test('creates an account from the link in its email, signs in with it and deletes it', async ({ page }) => {
	const email = uniqueEmail('cadastro');

	await page.goto('/sign-up');
	await expect(page.getByRole('heading', { level: 1, name: 'Criar uma conta' })).toBeVisible();
	await expectNoAxeViolations(page);
	await createAccount(page, email);

	// The link is used up once the account opens.
	await signIn(page, email, PASSWORD);
	await deleteAccount(page, email);
});

test('chooses a new password from the emailed link, which ends every session', async ({ page, browser }) => {
	const email = uniqueEmail('senha');

	await createAccount(page, email);
	await signIn(page, email, PASSWORD);

	const elsewhere = await browser.newContext();
	const other = await elsewhere.newPage();

	await other.goto('/forgot-password');
	await other.getByLabel('E-mail', { exact: true }).fill(email);
	await other.getByRole('button', { name: 'Enviar o link' }).click();
	await expect(other.getByRole('heading', { level: 1, name: 'Confira seu e-mail' })).toBeVisible();

	// The confirmation came first; this is the second email to the address.
	await other.goto(await linkSentTo(other.request, email, 2));
	await other.getByLabel('Nova senha', { exact: true }).fill(NEW_PASSWORD);
	await expectNoAxeViolations(other);
	await other.getByRole('button', { name: 'Salvar a senha' }).click();
	await expect(other.getByText('Nova senha salva', { exact: false })).toBeVisible();
	await elsewhere.close();

	// The session opened before the reset is gone.
	await page.reload();
	await expect(page.getByRole('button', { name: 'Entrar', exact: true })).toBeVisible();

	await page.getByLabel('E-mail', { exact: true }).fill(email);
	await page.getByLabel('Senha', { exact: true }).fill(PASSWORD);
	await page.getByRole('button', { name: 'Entrar', exact: true }).click();
	await expect(page.getByText('E-mail ou senha errados.')).toBeVisible();

	await signIn(page, email, NEW_PASSWORD);
	await deleteAccount(page, email);
});

test('moves the account to a new email once the link sent there is opened', async ({ page }) => {
	const email = uniqueEmail('antigo');
	const newEmail = uniqueEmail('novo');

	await createAccount(page, email);
	await signIn(page, email, PASSWORD);
	await page.goto('/account');
	await page.getByRole('button', { name: 'Trocar o e-mail' }).click();

	const dialog = page.getByRole('dialog', { name: 'Trocar o e-mail' });

	await dialog.getByLabel('Novo e-mail').fill(newEmail);
	await dialog.getByLabel('Sua senha', { exact: true }).fill(PASSWORD);
	await expectNoAxeViolations(page);
	await dialog.getByRole('button', { name: 'Enviar o link' }).click();
	await expect(page.getByText(`Um link foi para ${newEmail}.`, { exact: false })).toBeVisible();

	await page.goto(await linkSentTo(page.request, newEmail, 1));
	await page.getByRole('button', { name: 'Confirmar o novo endereço' }).click();
	await expect(page.getByText(`A conta agora entra com ${newEmail}.`, { exact: false })).toBeVisible();
	await expect(page.getByRole('heading', { level: 1, name: 'Conta e segurança' })).toBeVisible();

	await deleteAccount(page, newEmail);
});
