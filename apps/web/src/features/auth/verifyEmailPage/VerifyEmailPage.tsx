import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import { confirmEmail } from '@/api/account/authApi';
import { describeApiError } from '@/api/describeApiError';
import { useApiMutation } from '@/api/useApiMutation';
import { useToast } from '@/components/toast/toastContext';
import BusyButton from '@/components/ui/BusyButton';
import { API_ERROR_CODE, FAILURE_DISPLAY, ROUTES, TONE } from '@/constants/archeion';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { cx } from '@/lib/cx';

import authStyles from '../auth.module.css';
import AuthCard from '../authCard/AuthCard';
import type { SignInArrival } from '../domain/signInArrival';
import InvalidLinkActions from '../InvalidLinkActions';
import { useLinkToken } from '../linkToken';

/**
 * Where the link that confirms a new account's address lands. It waits for a click: a mail scanner
 * that opens every link would otherwise use it up before the person. Confirmed, the account opens
 * and the person signs in with the password they chose; the link never signs anyone in.
 */
export default function VerifyEmailPage(): ReactElement {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const { showToast } = useToast();
	const token = useLinkToken();
	const [isRefused, setIsRefused] = useState(false);
	const confirming = useApiMutation({ call: confirmEmail, invalidates: [], failureDisplay: FAILURE_DISPLAY.custom });
	const isInvalid = token === null || isRefused;

	useDocumentTitle(t('auth.verifyEmail.title'));

	async function handleConfirm(linkToken: string): Promise<void> {
		const result = await confirming.run(linkToken);

		if (result.ok) {
			const arrival: SignInArrival = { email: result.data.email, notice: 'emailConfirmed' };

			await navigate(ROUTES.signIn, { replace: true, state: arrival });

			return;
		}

		if (result.error === API_ERROR_CODE.account_link_invalid) {
			setIsRefused(true);

			return;
		}

		showToast({ tone: TONE.error, message: describeApiError(result.error, t) });
	}

	if (isInvalid) {
		return (
			<AuthCard title={t('auth.linkInvalid.title')} lead={t('auth.verifyEmail.invalid')}>
				<InvalidLinkActions label={t('auth.verifyEmail.invalidAction')} to={ROUTES.signUp} />
			</AuthCard>
		);
	}

	return (
		<AuthCard title={t('auth.verifyEmail.title')} lead={t('auth.verifyEmail.lead')}>
			<BusyButton
				className={cx('button', 'button-large', authStyles.authSubmit)}
				isBusy={confirming.isRunning}
				onClick={() => void handleConfirm(token)}
			>
				{confirming.isRunning ? t('auth.verifyEmail.confirming') : t('auth.verifyEmail.action')}
			</BusyButton>
		</AuthCard>
	);
}
