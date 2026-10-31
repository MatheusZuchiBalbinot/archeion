import { screen, within } from '@testing-library/react';
import i18n from 'i18next';
import { describe, expect, it } from 'vitest';

import { API_PATHS, type DriveEvent } from '@archeion/shared';

import { ROUTES } from '@/app/routes';
import { expectNoAxeViolations } from '@/test/expectNoAxeViolations';
import { ANA, file, mockApi, okResponse } from '@/test/mockApi';
import { HOME } from '@/test/mockDrive';
import { renderRoute } from '@/test/renderRoute';

const IN_HOME = { id: HOME.id, name: 'Casa', isRoot: false };
const CONTRACT = file('01900000-0000-7000-8000-000000000020', HOME.id, 'contrato.pdf', 1536);
const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = Date.now();

function eventOf(id: string, event: DriveEvent['event']): DriveEvent {
	return { id, event, item: { node: CONTRACT, location: IN_HOME, sharedUntil: null } };
}

const MOVED = eventOf('01900000-0000-7000-8000-0000000000e1', {
	kind: 'moved',
	at: new Date(NOW).toISOString(),
	name: null,
	folder: IN_HOME,
});
const CREATED = eventOf('01900000-0000-7000-8000-0000000000e2', {
	kind: 'created',
	at: new Date(NOW - DAY_MS).toISOString(),
	name: 'contrato.pdf',
	folder: null,
});

describe('ActivityPage', () => {
	it('tells what happened day by day, with each item linked to where it is, and has no accessibility violations', async () => {
		mockApi({
			[`GET ${API_PATHS.me}`]: () => okResponse(ANA),
			[`GET ${API_PATHS.activity}`]: () => okResponse({ items: [MOVED, CREATED], nextCursor: null }),
		});
		renderRoute(ROUTES.activity);

		const today = await screen.findByRole('region', { name: /hoje/i });
		const yesterday = screen.getByRole('region', { name: /ontem/i });

		expect(within(today).getByText(i18n.t('details.events.moved', { folder: 'Casa' }), { exact: false })).toBeDefined();
		expect(within(today).getByRole('link', { name: 'Casa' }).getAttribute('href')).toContain(HOME.id);
		expect(within(yesterday).getByRole('button', { name: i18n.t('viewer.openLabel', { name: 'contrato.pdf' }) })).toBeDefined();
		expect(screen.getByRole('link', { name: i18n.t('nav.activity') }).getAttribute('aria-current')).toBe('page');
		await expectNoAxeViolations();
	});

	it('says so when nothing has happened yet', async () => {
		mockApi({
			[`GET ${API_PATHS.me}`]: () => okResponse(ANA),
			[`GET ${API_PATHS.activity}`]: () => okResponse({ items: [], nextCursor: null }),
		});
		renderRoute(ROUTES.activity);

		expect(await screen.findByText(i18n.t('activityPage.empty'))).toBeDefined();
	});
});
