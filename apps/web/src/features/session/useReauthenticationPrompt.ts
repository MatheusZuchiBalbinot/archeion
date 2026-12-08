import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router';

import { describeApiError } from '@/api/describeApiError';
import { useToast } from '@/components/toast/toastContext';
import { API_ERROR_CODE, confirmPasswordRoute, TONE } from '@/constants/archeion';

/**
 * What to tell a person whose sign-in is too old for an action that cannot be undone: why, and the
 * way to type the password again, which comes back to this page for them to ask once more.
 */
export function useReauthenticationPrompt(): () => void {
	const { t } = useTranslation();
	const { showToast } = useToast();
	const navigate = useNavigate();
	const location = useLocation();

	return function promptReauthentication(): void {
		const confirmPath = confirmPasswordRoute(`${location.pathname}${location.search}`);

		showToast({
			tone: TONE.error,
			message: describeApiError(API_ERROR_CODE.reauthentication_required, t),
			actions: [{ label: t('session.reauthenticate'), onAction: () => void navigate(confirmPath) }],
		});
	};
}
