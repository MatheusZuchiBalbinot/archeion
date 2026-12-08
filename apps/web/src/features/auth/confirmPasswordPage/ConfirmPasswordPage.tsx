import { useRef, useState, type FormEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router';

import { RETURN_TO_PARAM, safeReturnPath, type ReauthenticateRequest } from '@archeion/shared';

import { reauthenticate } from '@/api/account/authApi';
import { describeApiError } from '@/api/describeApiError';
import { useApiMutation } from '@/api/useApiMutation';
import { useToast } from '@/components/toast/toastContext';
import BusyButton from '@/components/ui/BusyButton';
import { API_ERROR_CODE, FAILURE_DISPLAY, ROUTES, TONE } from '@/constants/archeion';
import { useSignedInUser } from '@/features/session/signedInUser';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

import authStyles from '../auth.module.css';
import AuthCard from '../authCard/AuthCard';
import PasswordField from '../fields/PasswordField';

/**
 * The password typed again, in the same session, before an action that cannot be undone (deleting
 * the account, ending every session). Then back to the page that asked, where the person does it
 * again; nothing runs here on their behalf.
 */
export default function ConfirmPasswordPage(): ReactElement {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const [searchParams] = useSearchParams();
	const { showToast } = useToast();
	const user = useSignedInUser();
	const passwordRef = useRef<HTMLInputElement>(null);
	const [password, setPassword] = useState('');
	const [passwordError, setPasswordError] = useState<string | null>(null);
	const confirming = useApiMutation({ call: reauthenticate, invalidates: [], failureDisplay: FAILURE_DISPLAY.custom });
	// Checked again: anything but a page of this app is dropped.
	const returnTo = safeReturnPath(searchParams.get(RETURN_TO_PARAM)) ?? ROUTES.account;

	useDocumentTitle(t('auth.confirmPassword.title'));

	function showPasswordError(error: string): void {
		setPassword('');
		setPasswordError(error);
		passwordRef.current?.focus();
	}

	async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
		event.preventDefault();

		if (password === '') {
			showPasswordError(t('auth.passwordMissing'));

			return;
		}

		const request: ReauthenticateRequest = { password };
		const result = await confirming.run(request);

		if (result.ok) {
			showToast({ tone: TONE.success, message: t('auth.confirmPassword.confirmed') });
			await navigate(returnTo, { replace: true });

			return;
		}

		if (result.error === API_ERROR_CODE.invalid_credentials) {
			showPasswordError(t('auth.confirmPassword.wrong'));

			return;
		}

		showToast({ tone: TONE.error, message: describeApiError(result.error, t) });
	}

	return (
		<AuthCard title={t('auth.confirmPassword.title')} lead={t('auth.confirmPassword.lead', { email: user.email })}>
			<form className={authStyles.authForm} onSubmit={(event) => void handleSubmit(event)} noValidate>
				{/* For the password manager: the account it should fill in, never shown nor sent. */}
				<input type="email" name="username" autoComplete="username" value={user.email} readOnly hidden />
				<PasswordField
					ref={passwordRef}
					label={t('auth.password')}
					value={password}
					error={passwordError}
					autoComplete="current-password"
					onChange={setPassword}
				/>
				<div className={authStyles.authActions}>
					<BusyButton type="submit" className="button" isBusy={confirming.isRunning}>
						{confirming.isRunning ? t('auth.confirmPassword.confirming') : t('auth.confirmPassword.action')}
					</BusyButton>
					<Link className="button button-secondary" to={returnTo}>
						{t('auth.confirmPassword.cancel')}
					</Link>
				</div>
			</form>
		</AuthCard>
	);
}
