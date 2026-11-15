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
 * the only way the web knows. Only the API saying so ends a known session: asking again and finding
 * no network keeps the person signed in, and the page they had.
 */
export function useCurrentUser(): CurrentUser {
	const { data, isError } = useQuery(meQuery);

	return toCurrentUser(data, isError);
}

function toCurrentUser(result: ApiResult<MeResponse> | undefined, isError: boolean): CurrentUser {
	if (result === undefined) {
		return isError ? { status: 'unavailable' } : { status: 'loading' };
	}

	if (result.ok) {
		return { status: 'signedIn', user: result.data };
	}

	if (result.error === API_ERROR_CODE.unauthorized) {
		return { status: 'signedOut' };
	}

	return { status: 'unavailable' };
}
