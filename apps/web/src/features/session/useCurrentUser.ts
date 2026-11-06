import { useQuery } from '@tanstack/react-query';

import type { MeResponse } from '@archeion/shared';

import { meQuery } from '@/api/account/sessionApi';
import type { ApiResult } from '@/api/client';
import { API_ERROR_CODE } from '@/constants/archeion';

export type CurrentUser =
	| { status: 'loading' }
	| { status: 'signedIn'; user: MeResponse }
	| { status: 'signedOut' }
	// The API did not answer: not the same as being signed out, so the app does not bounce to sign-in.
	| { status: 'unavailable' };

/**
 * Who is signed in, from `GET /api/me`. The session cookie is HttpOnly, so asking the API is
 * the only way the web knows.
 */
export function useCurrentUser(): CurrentUser {
	const { data } = useQuery(meQuery);

	return toCurrentUser(data);
}

function toCurrentUser(result: ApiResult<MeResponse> | undefined): CurrentUser {
	if (result === undefined) {
		return { status: 'loading' };
	}

	if (result.ok) {
		return { status: 'signedIn', user: result.data };
	}

	if (result.error === API_ERROR_CODE.unauthorized) {
		return { status: 'signedOut' };
	}

	return { status: 'unavailable' };
}
