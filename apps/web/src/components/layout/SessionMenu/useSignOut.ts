import { useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import type { SignOutResponse } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { signOut, signOutEverywhere } from '@/api/sessionApi';
import { useToast } from '@/components/toast/toastContext/toastContext';
import { ROUTES } from '@/constants/routes';
import { navigateTo } from '@/lib/navigation';

export type SignOutScope = 'thisDevice' | 'everywhere';

export type SignOutControls = {
	readonly signOutFrom: (scope: SignOutScope) => void;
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
		const hasSignedOut = result.ok || result.error === 'unauthorized';

		if (!hasSignedOut) {
			showToast({ tone: 'error', message: t('session.signOutFailed') });

			return;
		}

		// Nothing of the person who left may stay in the cache for the next one.
		queryClient.clear();

		const logoutUrl = result.ok ? result.data.logoutUrl : null;

		if (logoutUrl !== null && navigateTo(logoutUrl)) {
			return;
		}

		await navigate(ROUTES.signIn, { replace: true });
	}

	return { signOutFrom: (scope) => void signOutAndLeave(scope) };
}
