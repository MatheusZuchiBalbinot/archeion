import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it } from 'vitest';

import { API_PATHS, fillApiPath } from '@archeion/shared';

import { errorResponse, mockApi, okResponse } from '@/test/mockApi';
import { findRequest } from '@/test/mockDrive';

import NodeSummary from './NodeSummary';

const FILE_ID = '01900000-0000-7000-8000-000000000071';
const SUMMARY_PATH = fillApiPath(API_PATHS.nodeSummary, { nodeId: FILE_ID });

describe('NodeSummary', () => {
	it('asks for a summary in the person’s language only when asked, and shows it as text, line by line', async () => {
		const api = mockApi({ [`POST ${SUMMARY_PATH}`]: () => okResponse({ summary: '- Contas de outubro\n- <b>luz</b> e água' }) });

		render(<NodeSummary nodeId={FILE_ID} />);

		expect(findRequest(api, 'POST', SUMMARY_PATH)).toBeUndefined();

		const user = userEvent.setup();

		await user.click(screen.getByRole('button', { name: i18n.t('details.summary.start') }));

		expect(await screen.findByText(/Contas de outubro/)).toBeDefined();
		// Markup in the model's words stays words.
		expect(screen.getByText(/<b>luz<\/b> e água/)).toBeDefined();
		expect(findRequest(api, 'POST', SUMMARY_PATH)?.body).toEqual({ language: 'pt-BR' });
		expect(screen.getByRole('button', { name: i18n.t('details.summary.again') })).toBeDefined();
	});

	it('says when there is nothing to summarize yet', async () => {
		mockApi({ [`POST ${SUMMARY_PATH}`]: () => errorResponse(409, 'nothing_to_read') });

		render(<NodeSummary nodeId={FILE_ID} />);

		await userEvent.setup().click(screen.getByRole('button', { name: i18n.t('details.summary.start') }));

		expect((await screen.findByRole('alert')).textContent).toBe(i18n.t('details.summary.nothing'));
	});

	it('says when the requests of the day have run out', async () => {
		mockApi({ [`POST ${SUMMARY_PATH}`]: () => errorResponse(429, 'ai_quota_reached') });

		render(<NodeSummary nodeId={FILE_ID} />);

		await userEvent.setup().click(screen.getByRole('button', { name: i18n.t('details.summary.start') }));

		expect((await screen.findByRole('alert')).textContent).toBe(i18n.t('assistant.errors.quotaReached'));
	});
});
