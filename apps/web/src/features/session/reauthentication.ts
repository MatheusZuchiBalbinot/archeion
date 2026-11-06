import type { TFunction } from 'i18next';

import { REAUTHENTICATION_PATH } from '@archeion/shared';

import { describeApiError } from '@/api/describeApiError';
import type { ToastInput } from '@/components/toast/toastContext';
import { API_ERROR_CODE, TONE } from '@/constants/archeion';
import { navigateTo } from '@/lib/navigation';

/**
 * What to tell a person whose session is too old for an action that cannot be undone: why, and the
 * way to sign in again, which comes back to the account page for them to ask once more.
 */
export function reauthenticationToast(t: TFunction): ToastInput {
	const signInAgain = (): void => void navigateTo(new URL(REAUTHENTICATION_PATH, window.location.origin).href);

	return {
		tone: TONE.error,
		message: describeApiError(API_ERROR_CODE.reauthentication_required, t),
		actions: [{ label: t('session.reauthenticate'), onAction: signInAgain }],
	};
}
