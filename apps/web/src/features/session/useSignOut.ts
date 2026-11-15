import { useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import type { SignOutResponse } from '@archeion/shared';

import { signOut, signOutEverywhere } from '@/api/account/sessionApi';
import type { ApiResult } from '@/api/client';
import { useToast } from '@/components/toast/toastContext';
import { API_ERROR_CODE, ROUTES } from '@/constants/archeion';
import { navigateTo } from '@/lib/navigation';

import { reauthenticationToast } from './reauthentication';

export type SignOutScope = 'thisDevice' | 'everywhere';

export type SignOutControls = {
	readonly signOutFrom: (scope: SignOutScope) => void;
	// After the session ended some other way (the account deleted): the same way out.
	readonly leave: (logoutUrl: string | null) => Promise<void>;
};

const SIGN_OUT_REQUESTS: Readonly<Record<SignOutScope, () => Promise<ApiResult<SignOutResponse>>>> = {
	thisDevice: signOut,
	everywhere: signOutEverywhere,
};

export function useSignOut(): SignOutControls {
	const { t } = useTranslation();
	const queryClient = useQueryClient();
	const navigate = useNavigate();
	const { showToast } = useToast();
	// A second request while the first is on its way would only fail.
	const isSigningOutRef = useRef(false);

	async function signOutAndLeave(scope: SignOutScope): Promise<void> {
		if (isSigningOutRef.current) {
			return;
		}

		isSigningOutRef.current = true;

		const result = await SIGN_OUT_REQUESTS[scope]();

		isSigningOutRef.current = false;

		// A session that had already ended is as good as a successful sign-out.
		const hasSignedOut = result.ok || result.error === API_ERROR_CODE.unauthorized;

		if (!result.ok && result.error === API_ERROR_CODE.reauthentication_required) {
			showToast(reauthenticationToast(t));

			return;
		}

		if (!hasSignedOut) {
			showToast({ tone: 'error', message: t('session.signOutFailed') });

			return;
		}

		await leave(result.ok ? result.data.logoutUrl : null);
	}

	async function leave(logoutUrl: string | null): Promise<void> {
		// Nothing of the person who left may stay in the cache for the next one, nor in the tab: its
		// session storage holds only the editor's text kept when a session ended.
		queryClient.clear();
		forgetTabStorage();

		if (logoutUrl !== null && navigateTo(logoutUrl)) {
			return;
		}

		await navigate(ROUTES.signIn, { replace: true });
	}

	return { signOutFrom: (scope) => void signOutAndLeave(scope), leave };
}

function forgetTabStorage(): void {
	try {
		sessionStorage.clear();
	} catch {
		// Nothing to do: with blocked storage nothing was kept.
	}
}
