import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type FormEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import type { PasswordResetRequest } from '@archeion/shared';

import { resetPassword } from '@/api/account/authApi';
import { describeApiError } from '@/api/describeApiError';
import { useApiMutation } from '@/api/useApiMutation';
import { useToast } from '@/components/toast/toastContext';
import BusyButton from '@/components/ui/BusyButton';
import { API_ERROR_CODE, FAILURE_DISPLAY, ROUTES, TONE } from '@/constants/archeion';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { toLanguage } from '@/i18n/i18n';
import { cx } from '@/lib/cx';

import authStyles from '../auth.module.css';
import AuthCard from '../authCard/AuthCard';
import { newPasswordProblemOf } from '../domain/credentialChecks';
import type { SignInArrival } from '../domain/signInArrival';
import { newPasswordErrorText, newPasswordHint } from '../fields/credentialErrors';
import PasswordField from '../fields/PasswordField';
import InvalidLinkActions from '../InvalidLinkActions';
import { useLinkToken } from '../linkToken';

/**
 * Where the link to choose a new password lands. Saving it ends every session of the account, this
 * browser's too, so the person signs in afresh with it; the link never signs anyone in.
 */
export default function ResetPasswordPage(): ReactElement {
	const { t, i18n } = useTranslation();
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	const { showToast } = useToast();
	const token = useLinkToken();
	const passwordRef = useRef<HTMLInputElement>(null);
	const [password, setPassword] = useState('');
	const [passwordError, setPasswordError] = useState<string | null>(null);
	const [isRefused, setIsRefused] = useState(false);
	const saving = useApiMutation({ call: resetPassword, invalidates: [], failureDisplay: FAILURE_DISPLAY.custom });
	const isInvalid = token === null || isRefused;

	useDocumentTitle(t('auth.resetPassword.title'));

	function showPasswordError(error: string): void {
		setPasswordError(error);
		passwordRef.current?.focus();
	}

	async function handleSubmit(event: FormEvent<HTMLFormElement>, linkToken: string): Promise<void> {
		event.preventDefault();

		const lengthError = newPasswordErrorText(newPasswordProblemOf(password), t);

		if (lengthError !== null) {
			showPasswordError(lengthError);

			return;
		}

		const request: PasswordResetRequest = { token: linkToken, password, language: toLanguage(i18n.resolvedLanguage) };
		const result = await saving.run(request);

		if (result.ok) {
			// Every session ended: nothing of one that was open in this tab may stay in the cache.
			queryClient.clear();

			const arrival: SignInArrival = { email: result.data.email, notice: 'passwordReset' };

			await navigate(ROUTES.signIn, { replace: true, state: arrival });

			return;
		}

		if (result.error === API_ERROR_CODE.password_too_weak) {
			showPasswordError(describeApiError(result.error, t));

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
			<AuthCard title={t('auth.linkInvalid.title')} lead={t('auth.resetPassword.invalid')}>
				<InvalidLinkActions label={t('auth.resetPassword.invalidAction')} to={ROUTES.forgotPassword} />
			</AuthCard>
		);
	}

	return (
		<AuthCard title={t('auth.resetPassword.title')} lead={t('auth.resetPassword.lead')}>
			<form className={authStyles.authForm} onSubmit={(event) => void handleSubmit(event, token)} noValidate>
				<PasswordField
					ref={passwordRef}
					label={t('auth.newPassword')}
					value={password}
					error={passwordError}
					hint={newPasswordHint(t)}
					autoComplete="new-password"
					onChange={setPassword}
				/>
				<BusyButton type="submit" className={cx('button', 'button-large', authStyles.authSubmit)} isBusy={saving.isRunning}>
					{saving.isRunning ? t('auth.resetPassword.saving') : t('auth.resetPassword.action')}
				</BusyButton>
			</form>
		</AuthCard>
	);
}
