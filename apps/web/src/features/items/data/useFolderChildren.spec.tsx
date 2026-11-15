import { focusManager } from '@tanstack/react-query';
import { act, screen, waitFor } from '@testing-library/react';
import i18n from 'i18next';
import { afterEach, describe, expect, it } from 'vitest';

import { API_PATHS, fillPath } from '@archeion/shared';

import { ROUTES } from '@/constants/archeion';
import { errorResponse, okResponse, ROOT_FOLDER_ID, type MockResponse } from '@/test/mockApi';
import { HOME, mockDrive, WORK } from '@/test/mockDrive';
import { renderRoute } from '@/test/renderRoute';

// What the root's listing answers next, and how many times it was asked.
type ListingState = { isBusy: boolean; calls: number };

const ROOT_CHILDREN = fillPath(API_PATHS.folderChildren, { folderId: ROOT_FOLDER_ID });

// The person comes back to the tab, which refreshes what is on screen.
function returnToTab(): void {
	act(() => {
		focusManager.setFocused(false);
		focusManager.setFocused(true);
	});
}

function listingRoute(listing: ListingState): () => MockResponse {
	return () => {
		listing.calls += 1;

		if (listing.isBusy) {
			return errorResponse(503, 'server_busy');
		}

		return okResponse({ items: [HOME, WORK], nextCursor: null, childCounts: { [HOME.id]: 0, [WORK.id]: 0 } });
	};
}

afterEach(() => {
	focusManager.setFocused(undefined);
});

describe('a folder listing refreshed in the background', () => {
	it('keeps its items when the refresh fails, and tries again on its own', async () => {
		const listing: ListingState = { isBusy: false, calls: 0 };

		mockDrive({ extraRoutes: { [`GET ${ROOT_CHILDREN}`]: listingRoute(listing) } });
		renderRoute(ROUTES.home);
		await screen.findByRole('row', { name: /Trabalho/ });

		const asked = listing.calls;

		listing.isBusy = true;
		returnToTab();
		await waitFor(() => expect(listing.calls).toBeGreaterThanOrEqual(asked + 2));

		expect(screen.getByRole('row', { name: /Trabalho/ })).toBeDefined();
		expect(screen.getByRole('row', { name: /Casa/ })).toBeDefined();
	});

	it('says it failed when the first load fails after its tries', async () => {
		const listing: ListingState = { isBusy: true, calls: 0 };

		mockDrive({ extraRoutes: { [`GET ${ROOT_CHILDREN}`]: listingRoute(listing) } });
		renderRoute(ROUTES.home);

		expect(await screen.findByRole('button', { name: i18n.t('session.retry') })).toBeDefined();
		expect(listing.calls).toBeGreaterThan(1);
	});
});
