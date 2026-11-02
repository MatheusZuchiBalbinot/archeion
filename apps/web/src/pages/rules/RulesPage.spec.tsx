import { screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it } from 'vitest';

import { API_PATHS, createRuleRequestSchema, fillApiPath, ruleIdSchema, type RuleDto } from '@archeion/shared';

import { ROUTES } from '@/constants/routes';
import { expectNoAxeViolations } from '@/test/expectNoAxeViolations';
import { errorResponse, okResponse, type MockRoutes } from '@/test/mockApi';
import { findRequest, mockDrive, WORK } from '@/test/mockDrive';
import { renderRoute } from '@/test/renderRoute';

const RULE: RuleDto = {
	id: ruleIdSchema.parse('01900000-0000-7000-8000-0000000000e9'),
	nameContains: 'nota fiscal',
	fileType: 'document',
	destination: { id: WORK.id, name: 'Trabalho', isRoot: false },
	isEnabled: true,
	appliedCount: 3,
	createdAt: '2026-10-31T12:00:00.000Z',
};
const RULE_PATH = fillApiPath(API_PATHS.rule, { ruleId: RULE.id });

function ruleRoutes(items: ReadonlyArray<RuleDto>): MockRoutes {
	return {
		[`GET ${API_PATHS.rules}`]: () => okResponse({ items }),
		[`POST ${API_PATHS.rules}`]: () => okResponse(RULE),
		[`PATCH ${RULE_PATH}`]: () => okResponse({ ...RULE, isEnabled: false }),
		[`DELETE ${RULE_PATH}`]: () => new Response(null, { status: 204 }),
	};
}

describe('RulesPage', () => {
	it('creates a rule with the words, the kind and a folder picked from the tree', async () => {
		const api = mockDrive({ extraRoutes: ruleRoutes([]) });

		renderRoute(ROUTES.rules);

		const user = userEvent.setup();

		expect(await screen.findByText(i18n.t('rules.none'))).toBeDefined();
		await user.type(screen.getByRole('textbox', { name: i18n.t('rules.nameLabel') }), 'nota fiscal');
		await user.click(screen.getByRole('button', { name: i18n.t('rules.choose') }));

		const picker = screen.getByRole('dialog', { name: i18n.t('rules.chooseTitle') });

		expect(
			within(picker)
				.getByRole('button', { name: i18n.t('rules.chooseConfirm') })
				.hasAttribute('disabled'),
		).toBe(true);
		await user.click(await within(picker).findByRole('button', { name: i18n.t('folders.moveDialog.open', { name: 'Trabalho' }) }));
		await user.click(within(picker).getByRole('button', { name: i18n.t('rules.chooseConfirm') }));
		await user.click(screen.getByRole('button', { name: i18n.t('rules.create') }));

		expect(await screen.findByText(i18n.t('rules.created'))).toBeDefined();
		expect(createRuleRequestSchema.parse(findRequest(api, 'POST', API_PATHS.rules)?.body)).toEqual({
			nameContains: 'nota fiscal',
			fileType: null,
			destinationId: WORK.id,
		});
	});

	it('says the list failed to load, instead of saying there are no rules, and loads it again on request', async () => {
		let isDown = true;
		const routes: MockRoutes = {
			...ruleRoutes([RULE]),
			[`GET ${API_PATHS.rules}`]: () => (isDown ? errorResponse(500, 'internal_error') : okResponse({ items: [RULE] })),
		};

		mockDrive({ extraRoutes: routes });
		renderRoute(ROUTES.rules);

		const user = userEvent.setup();
		const message = await screen.findByText(i18n.t('states.loadFailed'));
		const alert = message.closest<HTMLElement>('[role="alert"]');

		expect(alert).not.toBeNull();
		expect(screen.queryByText(i18n.t('rules.none'))).toBeNull();
		isDown = false;
		await user.click(within(alert ?? document.body).getByRole('button', { name: i18n.t('session.retry') }));

		expect(await screen.findByText(/nota fiscal/)).toBeDefined();
	});

	it('lists the rules, turns one off and deletes one after asking, with no accessibility violations', async () => {
		const api = mockDrive({ extraRoutes: ruleRoutes([RULE]) });

		renderRoute(ROUTES.rules);

		const user = userEvent.setup();
		const toggle = await screen.findByRole('switch', { name: i18n.t('rules.enabledLabel', { words: 'nota fiscal' }) });

		expect(screen.getByText(i18n.t('rules.applied', { count: 3 }))).toBeDefined();
		await expectNoAxeViolations();
		await user.click(toggle);

		expect(findRequest(api, 'PATCH', RULE_PATH)?.body).toEqual({ isEnabled: false });

		await user.click(screen.getByRole('button', { name: i18n.t('rules.delete', { words: 'nota fiscal' }) }));
		await user.click(
			within(screen.getByRole('dialog', { name: i18n.t('rules.deleteTitle') })).getByRole('button', { name: i18n.t('rules.deleteConfirm') }),
		);

		expect(findRequest(api, 'DELETE', RULE_PATH)).toBeDefined();
	});
});
