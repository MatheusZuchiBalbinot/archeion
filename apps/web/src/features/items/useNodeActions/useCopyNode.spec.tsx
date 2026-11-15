import { screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it } from 'vitest';

import { API_PATHS, fillPath } from '@archeion/shared';

import { ROUTES } from '@/constants/archeion';
import { okResponse, type MockRoutes } from '@/test/mockApi';
import { mockDrive, WORK } from '@/test/mockDrive';
import { renderRoute } from '@/test/renderRoute';
import { pickRowAction } from '@/test/rowActions';

const JOB_ID = '01900000-0000-7000-8000-0000000000c7';
// Asked about this many times while the files arrive, the last one done.
const POLLS_UNTIL_DONE = 3;
// Under a poll's second, past the answer that says the copy is done.
const DONE_TIMEOUT_MS = (POLLS_UNTIL_DONE + 2) * 1000;

describe('copying a folder', () => {
	it('lists again only the folder the files arrive in while they do, and the rest once at the end', async () => {
		const copyOfWork = { ...WORK, id: '01900000-0000-7000-8000-0000000000c8', name: 'Trabalho (2)' };
		const copying = { id: JOB_ID, status: 'copying', totalFiles: 2, copiedFiles: 0, failedFiles: 0 };
		let polls = 0;
		const routes: MockRoutes = {
			[`POST ${fillPath(API_PATHS.nodeCopy, { nodeId: WORK.id })}`]: () => ({
				status: 202,
				body: { kind: 'folder', folder: copyOfWork, job: copying },
			}),
			[`GET ${fillPath(API_PATHS.copyJob, { jobId: JOB_ID })}`]: () => {
				polls += 1;

				return okResponse(polls < POLLS_UNTIL_DONE ? copying : { ...copying, status: 'done', copiedFiles: 2 });
			},
		};
		const api = mockDrive({ extraRoutes: routes });

		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await screen.findByRole('row', { name: /Trabalho/ });

		const usageBefore = api.requests.filter((request) => request.path === API_PATHS.meUsage).length;

		await pickRowAction(user, 'Trabalho', i18n.t('copies.action'));
		await screen.findByText(i18n.t('copies.toasts.folderCopied', { name: 'Trabalho (2)' }), {}, { timeout: DONE_TIMEOUT_MS });

		const usageAfter = api.requests.filter((request) => request.path === API_PATHS.meUsage).length;

		// Once when the copy starts, once when it ends: never at each poll.
		expect(usageAfter - usageBefore).toBeLessThanOrEqual(2);
		expect(polls).toBe(POLLS_UNTIL_DONE);
	});
});
