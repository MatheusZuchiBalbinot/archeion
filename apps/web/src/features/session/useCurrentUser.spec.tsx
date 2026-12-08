import { focusManager } from '@tanstack/react-query';
import { act, screen, waitFor } from '@testing-library/react';
import i18n from 'i18next';
import { afterEach, describe, expect, it } from 'vitest';

import { API_PATHS } from '@archeion/shared';

import { ROUTES } from '@/constants/archeion';
import { ANA, errorResponse, okResponse, type MockResponse } from '@/test/mockApi';
import { mockDrive } from '@/test/mockDrive';
import { renderRoute } from '@/test/renderRoute';

type MeAnswer = 'ok' | 'offline' | 'signedOut';

// What /api/me answers next, and how many times it was asked.
type MeState = { answer: MeAnswer; calls: number };

// The person comes back to the tab, which asks again who is signed in.
function returnToTab(): void {
	act(() => {
		focusManager.setFocused(false);
		focusManager.setFocused(true);
	});
}

function meRoute(me: MeState): () => MockResponse {
	return () => {
		me.calls += 1;

		if (me.answer === 'offline') {
			// What fetch does when no answer arrives.
			throw new TypeError('Failed to fetch');
		}

		return me.answer === 'ok' ? okResponse(ANA) : errorResponse(401, 'unauthorized');
	};
}

afterEach(() => {
	focusManager.setFocused(undefined);
});

describe('who is signed in, asked again while the app is open', () => {
	it('keeps the page when the question finds no network', async () => {
		const me: MeState = { answer: 'ok', calls: 0 };

		mockDrive({ extraRoutes: { [`GET ${API_PATHS.me}`]: meRoute(me) } });
		renderRoute(ROUTES.home);
		await screen.findByRole('heading', { level: 1, name: i18n.t('folders.rootName') });

		const asked = me.calls;

		me.answer = 'offline';
		returnToTab();
		await waitFor(() => expect(me.calls).toBeGreaterThan(asked));

		expect(screen.getByRole('heading', { level: 1, name: i18n.t('folders.rootName') })).toBeDefined();
		expect(screen.queryByText(i18n.t('session.unavailable'))).toBeNull();
	});

	it('still ends the session when the API says it is gone', async () => {
		const me: MeState = { answer: 'ok', calls: 0 };

		mockDrive({ extraRoutes: { [`GET ${API_PATHS.me}`]: meRoute(me) } });
		renderRoute(ROUTES.home);
		await screen.findByRole('heading', { level: 1, name: i18n.t('folders.rootName') });

		me.answer = 'signedOut';
		returnToTab();

		expect(await screen.findByRole('button', { name: i18n.t('signIn.action') })).toBeDefined();
	});

	it('says the API cannot be reached when the first question finds no network', async () => {
		mockDrive({ extraRoutes: { [`GET ${API_PATHS.me}`]: meRoute({ answer: 'offline', calls: 0 }) } });
		renderRoute(ROUTES.home);

		expect(await screen.findByText(i18n.t('session.unavailable'))).toBeDefined();
	});
});
