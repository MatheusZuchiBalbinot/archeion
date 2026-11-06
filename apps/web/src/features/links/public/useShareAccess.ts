import { useState } from 'react';

import type { DownloadLink } from '@archeion/shared';

import { requestShareAccess } from '@/api/links/sharesApi';
import { API_ERROR_CODE, STATUS } from '@/constants/archeion';
import type { ApiErrorCode } from '@/domain/errors/apiErrorCode';

export type ShareAccessState =
	| { readonly status: 'idle' }
	| { readonly status: 'opening' }
	| { readonly status: 'granted'; readonly grant: DownloadLink }
	| { readonly status: 'wrongPassword' }
	// Expired, revoked or used up meanwhile: the page then says the link is unavailable.
	| { readonly status: 'gone' }
	| { readonly status: 'failed' };

export type ShareAccess = {
	readonly state: ShareAccessState;
	// The download link, from the access already granted while it lasts, or from a new one.
	readonly open: (password: string | null) => Promise<DownloadLink | null>;
};

/**
 * Opening a shared file: one access counted per grant, and the grant reused while its link lasts,
 * so viewing and then downloading cost one access, not two.
 */
export function useShareAccess(token: string): ShareAccess {
	const [state, setState] = useState<ShareAccessState>({ status: 'idle' });

	async function open(password: string | null): Promise<DownloadLink | null> {
		const isGrantValid = state.status === STATUS.granted && new Date(state.grant.expiresAt).getTime() > Date.now();

		if (isGrantValid) {
			return state.grant;
		}

		setState({ status: 'opening' });

		const result = await requestShareAccess(token, password);

		if (result.ok) {
			setState({ status: 'granted', grant: result.data.download });

			return result.data.download;
		}

		setState(stateOfFailure(result.error));

		return null;
	}

	return { state, open };
}

function stateOfFailure(error: ApiErrorCode): ShareAccessState {
	if (error === API_ERROR_CODE.share_password_invalid) {
		return { status: 'wrongPassword' };
	}

	return error === API_ERROR_CODE.not_found ? { status: 'gone' } : { status: 'failed' };
}
