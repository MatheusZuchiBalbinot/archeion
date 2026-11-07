import { screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it } from 'vitest';

import { ACTIVITY_KIND_EVENTS, activityKindSchema, API_PATHS, NODE_EVENT_KINDS, type DriveEvent } from '@archeion/shared';

import { ROUTES } from '@/constants/archeion';
import { expectNoAxeViolations } from '@/test/expectNoAxeViolations';
import { ANA, file, mockApi, okResponse, type MockRequest, type MockResponse } from '@/test/mockApi';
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
	rewoundTo: null,
});
const CREATED = eventOf('01900000-0000-7000-8000-0000000000e2', {
	kind: 'created',
	at: new Date(NOW - DAY_MS).toISOString(),
	name: 'contrato.pdf',
	folder: null,
	rewoundTo: null,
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

	it('narrows to one kind of event, and says when none is left', async () => {
		const VIEWED = eventOf('01900000-0000-7000-8000-0000000000e3', {
			kind: 'viewed',
			at: new Date(NOW).toISOString(),
			name: null,
			folder: null,
			rewoundTo: null,
		});

		function answer(request: MockRequest): MockResponse {
			const kind = request.query.get('kind');

			if (kind === 'access' || kind === 'viewed') {
				return okResponse({ items: [VIEWED], nextCursor: null });
			}

			if (kind === 'sharing') {
				return okResponse({ items: [], nextCursor: null });
			}

			return okResponse({ items: [MOVED, CREATED], nextCursor: null });
		}

		mockApi({ [`GET ${API_PATHS.me}`]: () => okResponse(ANA), [`GET ${API_PATHS.activity}`]: answer });
		renderRoute(ROUTES.activity);

		const user = userEvent.setup();

		await screen.findByRole('region', { name: /hoje/i });
		await user.click(screen.getByRole('combobox', { name: i18n.t('activityPage.filters.kind') }));
		await user.click(screen.getByRole('option', { name: i18n.t('activityPage.filters.access') }));

		expect(await screen.findByText(i18n.t('details.events.viewed'), { exact: false })).toBeDefined();
		expect(screen.queryByText(i18n.t('details.events.moved', { folder: 'Casa' }), { exact: false })).toBeNull();

		await user.click(screen.getByRole('combobox', { name: i18n.t('activityPage.filters.kind') }));
		await user.click(screen.getByRole('option', { name: i18n.t('activityPage.filters.sharing') }));

		expect(await screen.findByText(i18n.t('activityPage.emptyFiltered'))).toBeDefined();

		// A single kind of event, listed under its group.
		await user.click(screen.getByRole('combobox', { name: i18n.t('activityPage.filters.kind') }));
		await user.click(screen.getByRole('option', { name: i18n.t('activityPage.filters.events.viewed') }));

		expect(await screen.findByText(i18n.t('details.events.viewed'), { exact: false })).toBeDefined();

		await user.click(screen.getByRole('button', { name: i18n.t('folders.filter.clear') }));

		expect(await screen.findByText(i18n.t('details.events.moved', { folder: 'Casa' }), { exact: false })).toBeDefined();
	});

	it('offers every kind of event in the filter, each under its group', async () => {
		mockApi({ [`GET ${API_PATHS.me}`]: () => okResponse(ANA), [`GET ${API_PATHS.activity}`]: () => okResponse({ items: [], nextCursor: null }) });
		renderRoute(ROUTES.activity);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('combobox', { name: i18n.t('activityPage.filters.kind') }));

		const options = screen.getAllByRole('option').map((option) => option.textContent);
		const expected = activityKindSchema.options.flatMap((group) => [
			i18n.t(`activityPage.filters.${group}`),
			...ACTIVITY_KIND_EVENTS[group].map((event) => i18n.t(`activityPage.filters.events.${event}`)),
		]);

		expect(options).toEqual([i18n.t('activityPage.filters.anyKind'), ...expected]);
		expect(options).toHaveLength(1 + activityKindSchema.options.length + NODE_EVENT_KINDS.length);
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
