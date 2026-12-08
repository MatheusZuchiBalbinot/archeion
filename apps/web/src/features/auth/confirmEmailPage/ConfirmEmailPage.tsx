import { useQueryClient } from '@tanstack/react-query';
import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import type { AccountAddress, EmailChangeConfirmRequest } from '@archeion/shared';

import { confirmEmailChange } from '@/api/account/authApi';
import { describeApiError } from '@/api/describeApiError';
import { QUERY_KEYS } from '@/api/queryKeys';
import { useApiMutation } from '@/api/useApiMutation';
import { useToast } from '@/components/toast/toastContext';
import BusyButton from '@/components/ui/BusyButton';
import { API_ERROR_CODE, FAILURE_DISPLAY, ROUTES, STATUS, TONE } from '@/constants/archeion';
import { useCurrentUser } from '@/features/session/useCurrentUser';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { toLanguage } from '@/i18n/i18n';
import { cx } from '@/lib/cx';

import authStyles from '../auth.module.css';
import AuthCard from '../authCard/AuthCard';
import type { SignInArrival } from '../domain/signInArrival';
import InvalidLinkActions from '../InvalidLinkActions';
import { useLinkToken } from '../linkToken';

/**
 * Where the link sent to a new address lands. It waits for a click, as every emailed link does.
 * The account moves to the address then; a person signed in here goes back to the account, anyone
 * else signs in with the new address.
 */
export default function ConfirmEmailPage(): ReactElement {
	const { t, i18n } = useTranslation();
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	const { showToast } = useToast();
	const currentUser = useCurrentUser();
	const token = useLinkToken();
	const [isRefused, setIsRefused] = useState(false);
	const confirming = useApiMutation({ call: confirmEmailChange, invalidates: [], failureDisplay: FAILURE_DISPLAY.custom });
	const isInvalid = token === null || isRefused;

	useDocumentTitle(t('auth.confirmEmail.title'));

	async function goOn({ email }: AccountAddress): Promise<void> {
		if (currentUser.status === STATUS.signedIn) {
			await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.me });
			showToast({ tone: TONE.success, message: t('auth.confirmEmail.changed', { email }) });
			await navigate(ROUTES.account, { replace: true });

			return;
		}

		const arrival: SignInArrival = { email, notice: 'emailChanged' };

		await navigate(ROUTES.signIn, { replace: true, state: arrival });
	}

	async function handleConfirm(linkToken: string): Promise<void> {
		const request: EmailChangeConfirmRequest = { token: linkToken, language: toLanguage(i18n.resolvedLanguage) };
		const result = await confirming.run(request);

		if (result.ok) {
			await goOn(result.data);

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
			<AuthCard title={t('auth.linkInvalid.title')} lead={t('auth.confirmEmail.invalid')}>
				<InvalidLinkActions label={t('auth.confirmEmail.invalidAction')} to={ROUTES.account} />
			</AuthCard>
		);
	}

	return (
		<AuthCard title={t('auth.confirmEmail.title')} lead={t('auth.confirmEmail.lead')}>
			<BusyButton
				className={cx('button', 'button-large', authStyles.authSubmit)}
				isBusy={confirming.isRunning}
				onClick={() => void handleConfirm(token)}
			>
				{confirming.isRunning ? t('auth.confirmEmail.confirming') : t('auth.confirmEmail.action')}
			</BusyButton>
		</AuthCard>
	);
}
