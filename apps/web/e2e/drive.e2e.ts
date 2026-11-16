import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { z } from 'zod';

import { API_PATHS, folderSchema, meResponseSchema, MIME_TYPE } from '@archeion/shared';

import { folderRoute } from '../src/constants/routes';

// A local Dex user of the tests' own (deploy/local/dex.yaml): Ana's drive is for trying the app.
const EMAIL = 'e2e@example.com';
const PASSWORD = 'password';
// A file that passes the upload's content check (it starts as a PDF) but has no page to read.
const DAMAGED_PDF = Buffer.from('%PDF-1.7\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n');
// A real one-page PDF with text, small enough to write out: pdf.js rebuilds the missing offsets table.
const PDF = Buffer.from(
	'%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n' +
		'3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 400 200]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj\n' +
		'4 0 obj<</Length 50>>stream\nBT /F1 20 Tf 40 100 Td (Contrato de aluguel) Tj ET\nendstream endobj\n' +
		'5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n',
);
const DIALOG_TAB_PRESSES = 8;
// Longer than a tooltip's grace after the pointer leaves its button.
const TOOLTIP_SETTLE_MS = 500;
// What a finger needs (WCAG's enhanced target size, the platforms' own guides).
const TOUCH_TARGET_PX = 44;
// Past the 100 items from which a list is drawn a window at a time.
const LONG_FOLDER_ITEMS = 130;
// Well under what the API holds in flight at once: past it, it answers 503 instead of queueing.
const CREATE_BATCH_SIZE = 10;
// A real one-pixel PNG: the upload check reads its signature.
const ONE_PIXEL_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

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
	await page.getByRole('button', { name: 'Novo', exact: true }).click();
	await page.getByRole('button', { name: 'Nova pasta' }).click();
	await nameField(page).fill(name);
	await page.getByRole('button', { name: 'Criar' }).click();
	await expect(page.getByRole('link', { name, exact: true })).toBeVisible();
}

// Runs pile up in the root folder until a new item lands past the first page of its list: each
// test works in a folder of its own, made through the API and opened by its address.
async function openWorkspace(page: Page): Promise<void> {
	const headers = { Origin: new URL(page.url()).origin };
	const me = meResponseSchema.parse(await (await page.request.get(API_PATHS.me)).json());

	// Never in someone else's drive: what a run leaves behind stays in the test account.
	expect(me.email).toBe(EMAIL);

	const workspaceRequest = { headers, data: { parentId: me.rootFolderId, name: unique('e2e') } };
	const workspace = folderSchema.parse(await (await page.request.post(API_PATHS.folders, workspaceRequest)).json());

	await page.goto(folderRoute(workspace.id));
	await expect(page.getByRole('heading', { level: 1, name: workspace.name })).toBeVisible();
}

// The picker behind "New" → "Upload files": an empty folder has another, behind its own button.
// The app's own file input, behind "New" wherever the page is; found by its label, as a person would.
function filePicker(page: Page): ReturnType<Page['locator']> {
	return page.getByLabel('Enviar arquivos', { exact: true });
}

async function uploadPdf(page: Page, name: string): Promise<void> {
	await filePicker(page).setInputFiles({ name, mimeType: MIME_TYPE.pdf, buffer: PDF });
	await expect(page.getByText(`“${name}” enviado.`)).toBeAttached();
	await expect(page.getByRole('table').getByText(name, { exact: true })).toBeVisible();
}

// The page takes the scheme in the same task, but what it redraws after (a list refetched, a chart)
// can still be moving: axe reads colors, so it waits for a still frame.
async function switchColorScheme(page: Page, colorScheme: 'light' | 'dark'): Promise<void> {
	await page.emulateMedia({ colorScheme });
	await page.waitForFunction(() => document.getAnimations().every((animation) => animation.playState !== 'running'));
	await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

async function pickRowAction(page: Page, itemName: string, action: string): Promise<void> {
	const trigger = page.getByRole('button', { name: `Ações de ${itemName}`, exact: true });

	await trigger.click();
	// Inside the menu that opened: the page can have a button with the same label elsewhere.
	await page
		.locator(`#${await trigger.getAttribute('aria-controls')}`)
		.getByRole('button', { name: action, exact: true })
		.click();
}

function isFocusInDialogOrBrowser(): boolean {
	const element = document.activeElement;

	return element === null || element === document.body || element.closest('dialog') !== null;
}

test.beforeEach(async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await signIn(page);
	await openWorkspace(page);
});

test('has no accessibility violations in a real browser, colour contrast included, in both themes', async ({ page }) => {
	await createFolder(page, unique('Acessível'));

	for (const colorScheme of ['light', 'dark'] as const) {
		// The theme follows the system's: emulating it switches the page between the two.
		await switchColorScheme(page, colorScheme);

		const results = await new AxeBuilder({ page }).analyze();

		expect(results.violations).toEqual([]);
	}
});

test('asked for less motion, ends every animation at once, a spinner aside', async ({ page }) => {
	await createFolder(page, unique('Parada'));
	await page.getByRole('link', { name: 'Recentes' }).click();
	await page.getByRole('button', { name: 'Novo', exact: true }).click();

	const durations = await page.evaluate(() =>
		document
			.getAnimations()
			.filter((animation) => !(animation.effect instanceof KeyframeEffect && animation.effect.target?.closest('.spin')))
			.map((animation) => Number(animation.effect?.getComputedTiming().duration ?? 0)),
	);

	expect(durations.every((duration) => duration <= 1)).toBe(true);
});

test('shows where the space goes, from the storage card, with no accessibility violations in either theme', async ({ page }) => {
	await uploadPdf(page, `${unique('espaço')}.pdf`);
	await page.getByRole('link', { name: 'Ver o que ocupa espaço' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Armazenamento' })).toBeVisible();
	await expect(page.getByRole('region', { name: 'Maiores arquivos' }).getByRole('table')).toBeVisible();

	for (const colorScheme of ['light', 'dark'] as const) {
		await switchColorScheme(page, colorScheme);

		const results = await new AxeBuilder({ page }).analyze();

		expect(results.violations).toEqual([]);
	}
});

test('tells what happened in the drive, day by day, with no accessibility violations in either theme', async ({ page }) => {
	const name = unique('Histórico');

	await createFolder(page, name);
	await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Atividade' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Atividade' })).toBeVisible();
	await expect(page.getByRole('region', { name: /hoje/i }).getByRole('link', { name, exact: true })).toBeVisible();

	for (const colorScheme of ['light', 'dark'] as const) {
		await switchColorScheme(page, colorScheme);

		const results = await new AxeBuilder({ page }).analyze();

		expect(results.violations).toEqual([]);
	}
});

test('can be installed: the page links a manifest whose icons load', async ({ page }) => {
	const manifestUrl = await page.locator('link[rel="manifest"]').getAttribute('href');
	const manifest = z
		.object({ name: z.string(), start_url: z.string(), icons: z.array(z.object({ src: z.string(), sizes: z.string() })).min(1) })
		.parse(await (await page.request.get(manifestUrl ?? '')).json());

	for (const icon of manifest.icons) {
		expect((await page.request.get(icon.src)).ok()).toBe(true);
	}

	expect(manifest.icons.map((icon) => icon.sizes)).toEqual(['192x192', '512x512']);
});

test('leaves the assistant out when the server has no model, and says so on its page, with no accessibility violations', async ({ page }) => {
	await expect(page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Regras' })).toBeVisible();
	// The link stays, and the page says what is missing.
	await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Assistente' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Assistente' })).toBeVisible();
	await expect(page.getByText('O assistente está desligado neste servidor')).toBeVisible();
	await expect(page.getByRole('textbox', { name: 'Pergunte ou peça uma mudança' })).toHaveCount(0);

	for (const colorScheme of ['light', 'dark'] as const) {
		await switchColorScheme(page, colorScheme);

		const results = await new AxeBuilder({ page }).analyze();

		expect(results.violations).toEqual([]);
	}
});

test('finds a file by a word inside it, once the indexer has read it', async ({ page }) => {
	const word = unique('palavra').replace(' ', '');
	const name = `${unique('nota')}.txt`;

	await filePicker(page).setInputFiles({ name, mimeType: MIME_TYPE.plainText, buffer: Buffer.from(`Lembrete: ${word} na terça.`) });
	await expect(page.getByText(`“${name}” enviado.`)).toBeAttached();

	// The API reads new files a few seconds after they arrive: search again until it has.
	await expect(async () => {
		await page.goto(`/search?q=${encodeURIComponent(word)}`);
		await expect(page.getByRole('region', { name: /Encontrado dentro de/ })).toBeVisible({ timeout: 2000 });
	}).toPass({ timeout: 25_000 });
	await expect(page.locator('mark', { hasText: word })).toBeVisible();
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

test('resizes the sidebar by dragging its edge, the page following, and keeps the width on reload', async ({ page }) => {
	const sidebar = page.getByRole('banner');
	const edge = page.getByRole('separator', { name: 'Largura da barra lateral' });
	const before = (await sidebar.boundingBox())?.width ?? 0;
	const handle = await edge.boundingBox();

	if (handle === null) {
		throw new Error('No edge to drag');
	}

	await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
	await page.mouse.down();
	await page.mouse.move(handle.x + handle.width / 2 + 80, handle.y + handle.height / 2, { steps: 5 });
	await page.mouse.up();

	const after = (await sidebar.boundingBox())?.width ?? 0;

	expect(after).toBeCloseTo(before + 80, 0);
	// The page starts where the sidebar now ends.
	expect((await page.getByRole('main').boundingBox())?.x).toBeCloseTo(after, 0);
	expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

	await page.reload();
	await expect(edge).toHaveAttribute('aria-valuenow', String(Math.round(after)));
});

test('keeps the top and the foot of the sidebar in a laptop window, only the views between them scrolling', async ({ page }) => {
	// At My files, with the folder tree closed.
	await page.getByRole('link', { name: 'Meus arquivos', exact: true }).first().click();

	for (const size of [
		{ width: 1366, height: 768 },
		{ width: 1280, height: 800 },
		{ width: 1280, height: 720 },
	]) {
		await page.setViewportSize(size);

		const sidebarOverflow = await page.getByRole('banner').evaluate((element) => element.scrollHeight - element.clientHeight);

		expect(sidebarOverflow).toBeLessThanOrEqual(0);
		await expect(page.getByRole('search')).toBeInViewport();
		await expect(page.getByRole('button', { name: 'Novo', exact: true })).toBeInViewport();
		await expect(page.getByRole('link', { name: 'Ver o que ocupa espaço' })).toBeInViewport();
		await expect(page.getByRole('button', { name: /^Conta de / })).toBeInViewport();
		// The way back for what was deleted by mistake, in sight without scrolling the sidebar.
		await expect(page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Lixeira' })).toBeInViewport({ ratio: 1 });
	}
});

test('does not scroll a page shorter than the window, on a narrow screen as on a wide one', async ({ page }) => {
	// The workspace is empty: the page is shorter than the window.
	for (const size of [
		{ width: 620, height: 912 },
		{ width: 1366, height: 900 },
	]) {
		await page.setViewportSize(size);
		await expect
			.poll(() => page.evaluate(() => document.documentElement.scrollHeight - document.documentElement.clientHeight))
			.toBeLessThanOrEqual(0);
	}
});

test('fits a 320 px wide screen without scrolling sideways', async ({ page }) => {
	await uploadPdf(page, `${unique('estreito')}.pdf`);
	// 320 CSS px: the width WCAG 1.4.10 asks content to reflow into (1280 px at 400% zoom).
	await page.setViewportSize({ width: 320, height: 640 });

	// Polled: right after a resize Chromium can still lay the page out with the wide screen's rules
	// for a frame; what has to fit is the page once the narrow ones apply. At most 0, not exactly 0:
	// the scrollbar's reserved gutter (scrollbar-gutter: stable) can leave the content narrower.
	await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

test('fits the trash in a 320 px wide screen, its restore button down to its icon', async ({ page }) => {
	const name = `${unique('na lixeira')}.pdf`;

	await uploadPdf(page, name);
	await pickRowAction(page, name, 'Mover para a lixeira');
	await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Lixeira' }).click();
	await page.setViewportSize({ width: 320, height: 640 });

	await expect(page.getByRole('button', { name: `Restaurar ${name}` })).toBeVisible();
	await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

test('shows the name of the open file in the viewer on a phone, above its controls', async ({ page }) => {
	const name = `${unique('Currículo - Ana Souza')}.pdf`;

	await uploadPdf(page, name);
	await page.setViewportSize({ width: 390, height: 844 });
	await page.getByRole('button', { name: `Abrir ${name}`, exact: true }).click();

	const title = page.getByRole('dialog', { name }).getByRole('heading', { level: 2, name });
	const box = await title.boundingBox();
	// What the person sees at the title's middle is the title, not a button laid over it.
	const isTitleOnTop = await title.evaluate((element) => {
		const rect = element.getBoundingClientRect();
		const topmost = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);

		return topmost !== null && element.contains(topmost);
	});

	expect(box?.width ?? 0).toBeGreaterThan(200);
	expect(isTitleOnTop).toBe(true);
	await expect(page.getByRole('button', { name: 'Fechar', exact: true })).toBeInViewport();
});

test('fits the bar of the PDF reader, search and buttons, in a 320 px wide phone', async ({ browser }) => {
	const name = `${unique('leitor estreito')}.pdf`;
	// A finger's pointer: the buttons are at their largest.
	const touch = await browser.newContext({ locale: 'pt-BR', hasTouch: true, isMobile: true, viewport: { width: 320, height: 640 } });
	const page = await touch.newPage();

	await page.emulateMedia({ reducedMotion: 'reduce' });
	await signIn(page);
	await openWorkspace(page);
	await uploadPdf(page, name);
	await page.getByRole('button', { name: `Abrir ${name}`, exact: true }).click();

	const viewer = page.getByRole('dialog', { name });

	// With a search typed, its count takes room too.
	await viewer.getByRole('searchbox', { name: 'Buscar' }).fill('aluguel');
	await expect(viewer.getByRole('status').filter({ hasText: '1 de 1' })).toBeVisible();

	const controls = viewer
		.getByRole('search')
		.getByRole('button')
		.or(viewer.getByRole('searchbox'))
		.or(viewer.getByRole('button', { name: /zoom|largura/ }));
	const outside = await controls.evaluateAll((elements) =>
		elements
			.filter((element) => {
				const rect = element.getBoundingClientRect();

				return rect.left < 0 || rect.right > document.documentElement.clientWidth;
			})
			.map((element) => element.getAttribute('aria-label') ?? element.tagName),
	);

	expect(await controls.count()).toBe(6);
	expect(outside).toEqual([]);
	await touch.close();
});

test('keeps the headings of the trash on one line in a laptop window', async ({ page }) => {
	const name = `${unique('cabeçalho')}.pdf`;

	await uploadPdf(page, name);
	await pickRowAction(page, name, 'Mover para a lixeira');
	await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Lixeira' }).click();
	await page.setViewportSize({ width: 1280, height: 800 });

	const nameHeading = await page.getByRole('columnheader', { name: 'Nome', exact: true }).boundingBox();

	for (const heading of ['Na lixeira', 'Exclusão em']) {
		const box = await page.getByRole('columnheader', { name: heading, exact: true }).boundingBox();

		expect(box?.height).toBe(nameHeading?.height);
	}
});

test('gives a finger targets of its size in menus and dialogs', async ({ browser }) => {
	const touch = await browser.newContext({ locale: 'pt-BR', hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
	const page = await touch.newPage();

	await page.emulateMedia({ reducedMotion: 'reduce' });
	await signIn(page);
	await openWorkspace(page);
	await page.getByRole('button', { name: 'Novo', exact: true }).first().click();

	const newMenuHeights = await page.getByRole('button', { name: 'Nova pasta' }).evaluate((element) => element.getBoundingClientRect().height);

	await page.getByRole('button', { name: 'Nova pasta' }).click();

	const dialogHeights = await page
		.getByRole('dialog')
		.getByRole('button')
		.evaluateAll((elements) => elements.map((element) => element.getBoundingClientRect().height));

	expect(newMenuHeights).toBeGreaterThanOrEqual(TOUCH_TARGET_PX);
	expect(Math.min(...dialogHeights)).toBeGreaterThanOrEqual(TOUCH_TARGET_PX);
	await touch.close();
});

test('keeps the storage bar in high contrast, which drops the colours it is drawn with', async ({ page }) => {
	await uploadPdf(page, `${unique('contraste')}.pdf`);
	await page.emulateMedia({ reducedMotion: 'reduce', forcedColors: 'active' });

	const card = page.getByRole('link', { name: /Ver o que ocupa espaço/ });
	const colours = await card.evaluate((element) => {
		const segment = element.querySelector('[aria-hidden="true"] > span');

		return { card: getComputedStyle(element).backgroundColor, segment: segment === null ? null : getComputedStyle(segment).backgroundColor };
	});

	expect(colours.segment).not.toBeNull();
	expect(colours.segment).not.toBe(colours.card);
});

test('keeps a tooltip open while the pointer rests on it', async ({ page }) => {
	const trigger = page.getByRole('button', { name: 'Detalhes (fica aberto ao trocar de página)' });
	const box = await trigger.boundingBox();

	expect(box).not.toBeNull();

	// The one tooltip of the page, in the top layer: found by its words, as screen readers skip it.
	const tooltip = page.locator('[popover]', { hasText: 'Detalhes (fica aberto ao trocar de página)' });

	await trigger.hover();
	await expect(tooltip).toBeVisible();
	// Up into the tooltip, which sits over the button's right edge.
	await page.mouse.move((box?.x ?? 0) + (box?.width ?? 0) - 4, (box?.y ?? 0) - 14, { steps: 4 });
	await page.waitForTimeout(TOOLTIP_SETTLE_MS);
	await expect(tooltip).toBeVisible();
});

test('works from the keyboard: the dialog takes focus, keeps it, closes on Escape and gives it back', async ({ page }) => {
	// "New" opens on its first action, "New folder"; picking it hands focus back to "New".
	const opener = page.getByRole('button', { name: 'Novo', exact: true });
	const name = unique('Pelo teclado');

	await opener.focus();
	await page.keyboard.press('Enter');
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
	await page.keyboard.press('Enter');
	await page.keyboard.type(name);
	await page.keyboard.press('Enter');
	await expect(page.getByRole('link', { name, exact: true })).toBeVisible();
	await expect(opener).toBeFocused();
});

test('opens the actions of an item from the keyboard and gives focus back to them', async ({ page }) => {
	const name = unique('Ações');
	const trigger = page.getByRole('button', { name: `Ações de ${name}`, exact: true });

	await createFolder(page, name);
	// The row's quick actions, shown on hover, show for the keyboard's focus too.
	await page.mouse.move(0, 0);
	await page.getByRole('link', { name, exact: true }).focus();
	// The star's wrapper is the quick actions' group, which fades in.
	const quickActions = page
		.getByRole('row')
		.filter({ hasText: name })
		.getByRole('button', { name: `Favoritar ${name}` })
		.locator('..');

	await expect(quickActions).toHaveCSS('opacity', '1');

	await trigger.focus();
	await page.keyboard.press('Enter');

	// The panel the trigger controls while open; it keeps its id from one opening to the next.
	const menu = page.locator(`[id="${(await trigger.getAttribute('aria-controls')) ?? ''}"]`);

	await expect(menu.getByRole('button', { name: 'Detalhes', exact: true })).toBeFocused();
	await page.keyboard.press('ArrowDown');
	await expect(menu.getByRole('button', { name: 'Ver atividade', exact: true })).toBeFocused();
	await page.keyboard.press('Escape');
	await expect(menu).toBeHidden();
	await expect(trigger).toBeFocused();

	// Details, activity, share the folder, request files, share as album, color, star, add to a
	// collection, then Rename: the ninth action.
	await page.keyboard.press('Enter');
	await page.keyboard.press('ArrowDown');
	await page.keyboard.press('ArrowDown');
	await page.keyboard.press('ArrowDown');
	await page.keyboard.press('ArrowDown');
	await page.keyboard.press('ArrowDown');
	await page.keyboard.press('ArrowDown');
	await page.keyboard.press('ArrowDown');
	await expect(menu.getByRole('button', { name: 'Adicionar a uma coleção', exact: true })).toBeFocused();
	await page.keyboard.press('ArrowDown');
	await page.keyboard.press('Enter');
	await expect(nameField(page)).toBeFocused();
	await page.keyboard.press('Escape');
	await expect(page.getByRole('dialog')).toBeHidden();
	await expect(trigger).toBeFocused();
});

test('keeps the focus in the list when an item leaves for the trash from its menu, on the heading once it is empty', async ({ page }) => {
	const first = unique('Foco 1');
	const second = unique('Foco 2');

	await createFolder(page, first);
	await createFolder(page, second);
	await pickRowAction(page, first, 'Mover para a lixeira');
	await expect(page.getByText(`“${first}” foi para a lixeira.`)).toBeVisible();
	await expect(page.getByRole('link', { name: second, exact: true })).toBeFocused();

	await pickRowAction(page, second, 'Mover para a lixeira');
	await expect(page.getByText(`“${second}” foi para a lixeira.`)).toBeVisible();
	await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
});

test('gives the focus back to the menu button when Escape closes the drawer from one of its links', async ({ page }) => {
	// Narrower than 54rem: the sidebar is a drawer.
	await page.setViewportSize({ width: 600, height: 900 });

	const menuButton = page.getByRole('button', { name: 'Abrir o menu' });

	await menuButton.click();
	await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Lixeira' }).focus();
	await page.keyboard.press('Escape');

	await expect(menuButton).toHaveAttribute('aria-expanded', 'false');
	await expect(menuButton).toBeFocused();
});

test('stars an item, which then shows in Favorites, and finds it by search', async ({ page }) => {
	const name = unique('Favorita');

	await createFolder(page, name);
	await pickRowAction(page, name, 'Favorito');
	await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Favoritos' }).click();
	await expect(page.getByRole('link', { name, exact: true })).toBeVisible();
	// A new page takes focus to its heading once it is in; typing before then would lose the Enter.
	await expect(page.getByRole('heading', { level: 1, name: 'Favoritos' })).toBeFocused();

	await page.getByRole('searchbox', { name: 'Buscar' }).fill(name);
	await page.keyboard.press('Enter');
	await expect(page.getByRole('heading', { level: 1, name: `Resultados para “${name}”` })).toBeVisible();
	await expect(page.getByRole('link', { name, exact: true })).toBeVisible();
	expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test('filters the open folder by name and kind, and groups it by kind, with no accessibility violations', async ({ page }) => {
	await openWorkspace(page);
	await createFolder(page, 'Contratos');
	await createFolder(page, 'Viagens');
	await uploadPdf(page, 'contrato-aluguel.pdf');

	await page.getByRole('searchbox', { name: 'Filtrar por nome' }).fill('contrat');
	await expect(page.getByRole('link', { name: 'Viagens', exact: true })).toHaveCount(0);
	await expect(page.getByRole('link', { name: 'Contratos', exact: true })).toBeVisible();
	await page.getByRole('combobox', { name: 'Tipo' }).click();
	await page.getByRole('option', { name: 'Documentos' }).click();
	await expect(page.getByRole('link', { name: 'Contratos', exact: true })).toHaveCount(0);
	await expect(page.getByRole('table').getByText('contrato-aluguel.pdf', { exact: true })).toBeVisible();

	await page.getByRole('button', { name: 'Limpar filtro' }).click();
	await page.getByRole('combobox', { name: 'Agrupar' }).click();
	await page.getByRole('option', { name: 'Por tipo' }).click();
	await expect(page.getByRole('rowheader', { name: 'Pastas 2 itens' })).toBeVisible();
	await expect(page.getByRole('rowheader', { name: 'Documentos 1 item' })).toBeVisible();

	for (const colorScheme of ['light', 'dark'] as const) {
		await switchColorScheme(page, colorScheme);
		expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
	}
});

test('uploads a file straight to storage and downloads it under its own name', async ({ page }) => {
	const name = `${unique('relatório')}.pdf`;

	await uploadPdf(page, name);

	const [download] = await Promise.all([page.waitForEvent('download'), pickRowAction(page, name, 'Baixar')]);

	expect(download.suggestedFilename()).toBe(name);

	// Its name opens the preview: the bytes read from storage (CORS allows the app's GET) and drawn
	// by pdf.js.
	await page.getByRole('button', { name: `Abrir ${name}`, exact: true }).click();

	const preview = page.getByRole('dialog', { name });

	await expect(preview.getByText('Página 1 de 1', { exact: true })).toBeVisible();
	expect((await new AxeBuilder({ page }).include('dialog').analyze()).violations).toEqual([]);
	await page.keyboard.press('Escape');
});

test('moves a file dragged onto a folder, and shows its details beside the list', async ({ page }) => {
	const fileName = `${unique('arrastado')}.pdf`;
	const folderName = unique('Destino');

	await createFolder(page, folderName);
	await uploadPdf(page, fileName);
	await page
		.getByRole('row')
		.filter({ hasText: fileName })
		.dragTo(page.getByRole('row').filter({ hasText: folderName }));
	await expect(page.getByText('1 item movido.')).toBeVisible();
	await expect(page.getByRole('table').getByText(fileName, { exact: true })).toBeHidden();

	await page.getByRole('table').getByRole('link', { name: folderName, exact: true }).click();
	await pickRowAction(page, fileName, 'Detalhes');

	const panel = page.getByRole('region', { name: 'Detalhes' });

	await expect(panel.getByRole('heading', { level: 3, name: fileName })).toBeVisible();
	await expect(panel.getByRole('link', { name: folderName })).toBeVisible();
	expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test('replaces a file with a new upload, keeps the old content as a version and restores it', async ({ page }) => {
	const name = `${unique('versão')}.pdf`;
	const newer = Buffer.concat([PDF, Buffer.from('% segunda versão\n')]);

	await uploadPdf(page, name);
	await filePicker(page).setInputFiles({ name, mimeType: MIME_TYPE.pdf, buffer: newer });
	await page.getByRole('button', { name: `Substituir ${name}` }).click();
	await expect(page.getByText(`“${name}” enviado.`).last()).toBeAttached();

	await pickRowAction(page, name, 'Detalhes');

	const versions = page.getByRole('region', { name: 'Versões anteriores' });

	await expect(versions.getByRole('listitem')).toHaveCount(1);
	// The panel, found by the heading that names it: axe takes a selector, not a role.
	const panelHeading = await page.getByRole('region', { name: 'Detalhes' }).getAttribute('aria-labelledby');

	expect((await new AxeBuilder({ page }).include(`[aria-labelledby="${panelHeading ?? ''}"]`).analyze()).violations).toEqual([]);

	await versions.getByRole('button', { name: /^Restaurar a versão de/ }).click();
	await expect(page.getByText(/restaurada em/)).toBeVisible();
	await expect(versions.getByRole('listitem')).toHaveCount(1);
	await expect(page.getByRole('region', { name: 'Detalhes' }).getByText(`${String(PDF.length)} B`)).toBeVisible();
});

test('a share link opens for someone signed out, and downloads the file', async ({ page, browser }) => {
	const name = `${unique('compartilhado')}.pdf`;

	await uploadPdf(page, name);
	await pickRowAction(page, name, 'Compartilhar');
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

test('an upload link lets someone signed out send a file into the folder', async ({ page, browser }) => {
	const folderName = unique('Recebidos');
	const fileName = `${unique('enviado')}.pdf`;

	await createFolder(page, folderName);
	await pickRowAction(page, folderName, 'Pedir arquivos');
	await page.getByRole('dialog').getByRole('button', { name: 'Criar link' }).click();

	const uploadUrl = await page.getByLabel('Novo link').inputValue();
	const stranger = await browser.newContext();
	const strangerPage = await stranger.newPage();

	await strangerPage.goto(uploadUrl);
	await expect(strangerPage.getByRole('heading', { level: 1, name: `Envie arquivos para “${folderName}”` })).toBeVisible();
	expect((await new AxeBuilder({ page: strangerPage }).analyze()).violations).toEqual([]);
	await strangerPage.locator('input[type="file"]').setInputFiles({ name: fileName, mimeType: MIME_TYPE.pdf, buffer: PDF });
	await expect(strangerPage.getByText('Enviado', { exact: true })).toBeVisible();
	await stranger.close();

	await page.keyboard.press('Escape');
	await page.getByRole('table').getByRole('link', { name: folderName, exact: true }).click();
	await expect(page.getByRole('table').getByText(fileName, { exact: true })).toBeVisible();
});

test('draws a long folder a window at a time, and End still reaches its last item', async ({ page }) => {
	const headers = { Origin: new URL(page.url()).origin };
	// The test's own workspace, opened before each test: its id is the last part of the address.
	const workspaceId = new URL(page.url()).pathname.split('/').at(-1) ?? '';
	const workspace = folderSchema.parse(
		await (await page.request.post(API_PATHS.folders, { headers, data: { parentId: workspaceId, name: 'longa' } })).json(),
	);
	const names = Array.from({ length: LONG_FOLDER_ITEMS }, (_, index) => `pasta ${String(index + 1).padStart(3, '0')}`);

	for (let start = 0; start < names.length; start += CREATE_BATCH_SIZE) {
		const batch = names.slice(start, start + CREATE_BATCH_SIZE);
		const created = await Promise.all(batch.map((name) => page.request.post(API_PATHS.folders, { headers, data: { parentId: workspace.id, name } })));

		const isEveryCreated = created.every((response) => response.ok());

		expect(isEveryCreated).toBe(true);
	}

	await page.goto(folderRoute(workspace.id));

	const table = page.getByRole('table');
	const loadMore = page.getByRole('button', { name: 'Carregar mais' });

	// Pages of 50: the list turns virtual past 100 items, and from then on may ask for the rest by
	// itself as its end is in view, so the button is pressed only while it is still there.
	await expect(async () => {
		if (await loadMore.isVisible()) {
			await loadMore.click();
		}

		await expect(table).toHaveAttribute('aria-rowcount', String(LONG_FOLDER_ITEMS + 1), { timeout: 1000 });
	}).toPass();
	expect(await table.locator('[data-node-id]').count()).toBeLessThan(LONG_FOLDER_ITEMS);

	// "Load more" sits at the end, so the page is there now: back to the top, where the first rows are drawn.
	await page.evaluate(() => window.scrollTo(0, 0));

	const firstLink = table.getByRole('link', { name: 'pasta 001', exact: true });

	// The virtual list draws the top rows again as the scroll settles: the focus is put on the first
	// item once it holds there, or End would go to the page and only scroll it.
	await expect(firstLink).toBeInViewport();
	await expect(async () => {
		await firstLink.focus();
		await expect(firstLink).toBeFocused({ timeout: 500 });
	}).toPass();
	await page.keyboard.press('End');
	await expect(table.getByRole('link', { name: names.at(-1), exact: true })).toBeFocused();
	await page.keyboard.press('Home');
	await expect(table.getByRole('link', { name: 'pasta 001', exact: true })).toBeFocused();
	expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test('reads a PDF in the viewer, finds a word in it, and says when a PDF is damaged', async ({ page }) => {
	await filePicker(page).setInputFiles([
		{ name: 'aluguel.pdf', mimeType: MIME_TYPE.pdf, buffer: PDF },
		{ name: 'quebrado.pdf', mimeType: MIME_TYPE.pdf, buffer: DAMAGED_PDF },
	]);
	await expect(page.getByRole('table').getByText('quebrado.pdf', { exact: true })).toBeVisible();
	await page.getByRole('button', { name: 'Abrir aluguel.pdf', exact: true }).click();

	const viewer = page.getByRole('dialog', { name: 'aluguel.pdf' });

	await expect(viewer.getByText('Página 1 de 1', { exact: true })).toBeVisible();
	await expect(viewer.getByRole('region', { name: 'Páginas do PDF' }).getByText('Contrato de aluguel').first()).toBeAttached();
	await viewer.getByRole('searchbox', { name: 'Buscar' }).fill('aluguel');
	await expect(viewer.getByRole('status').filter({ hasText: '1 de 1' })).toBeVisible();
	expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

	// The viewer's stylesheet, now loaded, leaves the app's own dialogs and sidebar as they were.
	await expect(viewer).toHaveCSS('font-family', /Plus Jakarta Sans/);
	await expect(page.getByRole('banner')).toHaveCSS('position', 'fixed');

	await viewer.getByRole('button', { name: 'Próxima', exact: true }).click();
	await expect(page.getByRole('dialog', { name: 'quebrado.pdf' }).getByText(/Não foi possível ler este arquivo/)).toBeVisible();
});

test('edits a Markdown file in the browser and compares the version it replaced', async ({ page }) => {
	const name = `${unique('roteiro')}.md`;

	await filePicker(page).setInputFiles({ name, mimeType: MIME_TYPE.markdown, buffer: Buffer.from('# Lisboa\n\n- Belém') });
	await expect(page.getByText(`“${name}” enviado.`)).toBeAttached();
	await page.getByRole('button', { name: `Abrir ${name}`, exact: true }).click();

	const preview = page.getByRole('dialog', { name });

	await preview.getByRole('button', { name: 'Editar' }).click();

	const editor = preview.getByRole('textbox', { name: `Texto de ${name}` });

	await editor.press('ControlOrMeta+End');
	await editor.pressSequentially('\n- Sintra');
	await expect(preview.getByText('Sintra', { exact: true })).toBeVisible();
	await editor.press('ControlOrMeta+s');
	await expect(page.getByText(`“${name}” salvo. A versão anterior ficou no histórico.`)).toBeVisible();
	await page.keyboard.press('Escape');

	await pickRowAction(page, name, 'Detalhes');
	await page
		.getByRole('region', { name: 'Versões anteriores' })
		.getByRole('button', { name: /^Comparar a versão de/ })
		.click();

	const diff = page.getByRole('dialog', { name: `O que mudou em “${name}”` });

	await expect(diff.getByText('+1 linha')).toBeVisible();
	await expect(diff.getByRole('cell', { name: '- Sintra' })).toBeVisible();
	expect((await new AxeBuilder({ page }).include('dialog').analyze()).violations).toEqual([]);
});

test('shows images as photos, month by month, and opens them in the viewer', async ({ page }) => {
	const name = `${unique('foto')}.png`;

	await filePicker(page).setInputFiles({ name, mimeType: MIME_TYPE.png, buffer: ONE_PIXEL_PNG });
	await expect(page.getByText(`“${name}” enviado.`)).toBeAttached();
	await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Fotos' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Fotos' })).toBeVisible();

	for (const colorScheme of ['light', 'dark'] as const) {
		await switchColorScheme(page, colorScheme);
		expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
	}

	await page.getByRole('button', { name: `Abrir ${name}`, exact: true }).click();
	await expect(page.getByRole('dialog', { name })).toBeVisible();
	await expect(page.getByRole('dialog', { name }).getByRole('button', { name: 'Tela cheia' })).toBeVisible();

	// One notch of the wheel zooms a step, not all the way in at once.
	const photo = page.getByRole('dialog', { name }).getByRole('img').first();
	const photoBox = await photo.boundingBox();

	await page.mouse.move((photoBox?.x ?? 0) + (photoBox?.width ?? 0) / 2, (photoBox?.y ?? 0) + (photoBox?.height ?? 0) / 2);
	await page.mouse.wheel(0, -100);
	await expect
		.poll(() => photo.evaluate((element) => new DOMMatrix(getComputedStyle(element.parentElement ?? element).transform).a))
		.toBeGreaterThan(1.1);
	expect(await photo.evaluate((element) => new DOMMatrix(getComputedStyle(element.parentElement ?? element).transform).a)).toBeLessThan(1.5);
});

test('a rule sends a matching new file from My files to its folder', async ({ page }) => {
	// Starting with digits, it sorts before the folders earlier runs left in My files: the picker's
	// first page shows it.
	const folderName = unique('000 Notas');
	const words = unique('nota fiscal');
	const fileName = `${words} março.pdf`;
	const headers = { Origin: new URL(page.url()).origin };
	const me = meResponseSchema.parse(await (await page.request.get(API_PATHS.me)).json());
	const folder = folderSchema.parse(
		await (await page.request.post(API_PATHS.folders, { headers, data: { parentId: me.rootFolderId, name: folderName } })).json(),
	);

	await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Regras' }).click();
	await page.getByRole('textbox', { name: 'Quando o nome tiver' }).fill(words);
	await page.getByRole('button', { name: 'Escolher pasta' }).click();

	const picker = page.getByRole('dialog', { name: 'Para onde a regra manda os arquivos' });

	await picker.getByRole('button', { name: `Abrir ${folderName}` }).click();
	await picker.getByRole('button', { name: 'Usar esta pasta' }).click();
	await page.getByRole('button', { name: 'Criar regra' }).click();
	await expect(page.getByText('Regra criada.')).toBeVisible();
	expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

	await page.goto('/');
	await filePicker(page).setInputFiles({ name: fileName, mimeType: MIME_TYPE.pdf, buffer: PDF });
	await expect(page.getByText(`“${fileName}” enviado e organizado por uma regra.`)).toBeAttached();
	await page.goto(folderRoute(folder.id));
	await expect(page.getByRole('table').getByText(fileName, { exact: true })).toBeVisible();
});

test('restores from the trash through the conflict dialog', async ({ page }) => {
	const name = unique('Conflito');

	await createFolder(page, name);
	await pickRowAction(page, name, 'Mover para a lixeira');
	await expect(page.getByText(`“${name}” foi para a lixeira.`)).toBeVisible();
	await createFolder(page, name);

	const workspaceUrl = page.url();

	await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Lixeira' }).click();

	// Emptying cannot be undone: it asks, with focus on Cancel, and Escape backs out.
	await page.getByRole('button', { name: 'Esvaziar a lixeira' }).click();

	const confirmEmpty = page.getByRole('dialog', { name: 'Esvaziar a lixeira?' });

	await expect(confirmEmpty.getByRole('button', { name: 'Cancelar' })).toBeFocused();
	expect((await new AxeBuilder({ page }).include('dialog').analyze()).violations).toEqual([]);
	await page.keyboard.press('Escape');
	await expect(confirmEmpty).toBeHidden();

	await page.getByRole('button', { name: `Restaurar ${name}` }).click();

	const dialog = page.getByRole('dialog', { name: 'Nome já usado' });

	await expect(dialog).toBeVisible();
	await expect(dialog.getByRole('button', { name: 'Renomear' })).toBeVisible();
	expect((await new AxeBuilder({ page }).include('dialog').analyze()).violations).toEqual([]);
	await dialog.getByRole('button', { name: 'Renomear' }).click();
	await expect(page.getByText('1 item restaurado.')).toBeVisible();
	await page.goto(workspaceUrl);
	await expect(page.getByRole('link', { name: `${name} (2)`, exact: true })).toBeVisible();
});
