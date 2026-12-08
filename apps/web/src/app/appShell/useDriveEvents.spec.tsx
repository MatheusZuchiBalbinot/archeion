import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { API_PATHS, type LocatedNode } from '@archeion/shared';

import { ROUTES } from '@/constants/archeion';
import { FakeEventSource } from '@/test/fakeEventSource';
import { ANA, file, mockApi, okResponse, ROOT_FOLDER_ID } from '@/test/mockApi';
import { renderRoute } from '@/test/renderRoute';

const LOCATION = { id: ROOT_FOLDER_ID, name: '', isRoot: true };
const CONTRACT: LocatedNode = {
	node: { ...file('01900000-0000-7000-8000-000000000020', ROOT_FOLDER_ID, 'contrato.pdf', 1536), isStarred: true },
	location: LOCATION,
	sharedUntil: null,
};
const RECEIPT: LocatedNode = {
	node: { ...file('01900000-0000-7000-8000-000000000021', ROOT_FOLDER_ID, 'recibo.pdf', 2048), isStarred: true },
	location: LOCATION,
	sharedUntil: null,
};
const COUNTS = { folder: 0, image: 0, video: 0, document: 1, spreadsheet: 0, presentation: 0, archive: 0 };

describe('the live drive', () => {
	it('shows what changed elsewhere (another tab, the worker) once the stream tells of it', async () => {
		let starred: ReadonlyArray<LocatedNode> = [CONTRACT];

		mockApi({
			[`GET ${API_PATHS.me}`]: () => okResponse(ANA),
			[`GET ${API_PATHS.starred}`]: () => okResponse({ items: starred, nextCursor: null }),
			[`GET ${API_PATHS.starredTypes}`]: () => okResponse({ counts: COUNTS }),
		});
		renderRoute(ROUTES.starred);
		await screen.findByRole('row', { name: /contrato\.pdf/ });

		const stream = FakeEventSource.last();

		starred = [CONTRACT, RECEIPT];
		stream.open();
		stream.emit('change', { type: 'item_renamed', folderIds: [ROOT_FOLDER_ID], jobId: null });

		expect(stream.url).toBe(API_PATHS.driveEvents);
		expect(await screen.findByRole('row', { name: /recibo\.pdf/ })).toBeDefined();
	});
});
