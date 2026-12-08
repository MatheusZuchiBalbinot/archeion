import { screen } from '@testing-library/react';
import i18n from 'i18next';
import { describe, expect, it } from 'vitest';

import { API_PATHS } from '@archeion/shared';

import { ROUTES } from '@/constants/archeion';
import { ANA, errorResponse, mockApi, okResponse } from '@/test/mockApi';
import { renderRoute } from '@/test/renderRoute';

describe('a session that ends while the app is open', () => {
	it('takes the person to the sign-in page on the next request that finds it gone', async () => {
		let isSessionOpen = true;

		mockApi({
			[`GET ${API_PATHS.me}`]: () => (isSessionOpen ? okResponse(ANA) : errorResponse(401, 'unauthorized')),
			[`GET ${API_PATHS.starred}`]: () => {
				// Ended elsewhere, or expired, just before this request.
				isSessionOpen = false;

				return errorResponse(401, 'unauthorized');
			},
		});
		renderRoute(ROUTES.starred);

		expect(await screen.findByRole('button', { name: i18n.t('signIn.action') })).toBeDefined();
	});
});
