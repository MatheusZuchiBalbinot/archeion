import { useRef, useState, type FormEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { EmailChangeRequest } from '@archeion/shared';

import { requestEmailChange } from '@/api/account/authApi';
import { describeApiError } from '@/api/describeApiError';
import { useApiMutation } from '@/api/useApiMutation';
import { useToast } from '@/components/toast/toastContext';
import BusyButton from '@/components/ui/BusyButton';
import Dialog from '@/components/ui/overlays/dialog/Dialog';
import { API_ERROR_CODE, FAILURE_DISPLAY, TONE } from '@/constants/archeion';
import { emailProblemOf } from '@/features/auth/domain/credentialChecks/credentialChecks';
import { emailErrorText } from '@/features/auth/fields/credentialErrors';
import EmailField from '@/features/auth/fields/EmailField';
import PasswordField from '@/features/auth/fields/PasswordField';
import { toLanguage } from '@/i18n/i18n';

type ChangeEmailDialogProps = {
	readonly email: string;
	readonly onClose: () => void;
};

type FieldErrors = { readonly email: string | null; readonly password: string | null };

const NO_ERRORS: FieldErrors = { email: null, password: null };

/**
 * Nothing changes yet: the new address gets a link, and the account moves only once it is opened, so a slip of the
 * keyboard never locks the person out.
 */
export default function ChangeEmailDialog({ email, onClose }: ChangeEmailDialogProps): ReactElement {
	const { t, i18n } = useTranslation();
	const { showToast } = useToast();
	const emailRef = useRef<HTMLInputElement>(null);
	const passwordRef = useRef<HTMLInputElement>(null);
	const [newEmail, setNewEmail] = useState('');
	const [password, setPassword] = useState('');
	const [errors, setErrors] = useState<FieldErrors>(NO_ERRORS);
	const sending = useApiMutation({ call: requestEmailChange, invalidates: [], failureDisplay: FAILURE_DISPLAY.custom });

	function showErrors(fieldErrors: FieldErrors): void {
		setErrors(fieldErrors);
		(fieldErrors.email === null ? passwordRef : emailRef).current?.focus();
	}

	function emailErrorOf(typed: string): string | null {
		const isSameAddress = typed.trim().toLowerCase() === email.toLowerCase();

		if (isSameAddress) {
			return t('account.email.same');
		}

		return emailErrorText(emailProblemOf(typed), t);
	}

	async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
		event.preventDefault();

		const fieldErrors: FieldErrors = {
			email: emailErrorOf(newEmail),
			password: password === '' ? t('auth.passwordMissing') : null,
		};
		const hasErrors = fieldErrors.email !== null || fieldErrors.password !== null;

		if (hasErrors) {
			showErrors(fieldErrors);

			return;
		}

		const request: EmailChangeRequest = {
			email: newEmail.trim(),
			password,
			language: toLanguage(i18n.resolvedLanguage),
		};
		const result = await sending.run(request);

		if (result.ok) {
			showToast({ tone: TONE.success, message: t('account.email.sent', { email: request.email }) });
			onClose();

			return;
		}

		if (result.error === API_ERROR_CODE.invalid_credentials) {
			setPassword('');
			showErrors({ email: null, password: t('account.email.wrong') });

			return;
		}

		setErrors(NO_ERRORS);
		showToast({ tone: TONE.error, message: describeApiError(result.error, t) });
	}

	return (
		<Dialog title={t('account.email.dialogTitle')} onClose={onClose}>
			<form onSubmit={(event) => void handleSubmit(event)} noValidate>
				{/* For the password manager: the account the password belongs to, never shown. */}
				<input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
				<EmailField
					ref={emailRef}
					label={t('account.email.newEmail')}
					value={newEmail}
					error={errors.email}
					autoComplete="email"
					onChange={setNewEmail}
				/>
				<PasswordField
					ref={passwordRef}
					label={t('account.email.password')}
					value={password}
					error={errors.password}
					autoComplete="current-password"
					onChange={setPassword}
				/>
				<div className="dialog-actions">
					<button type="button" className="button button-secondary" onClick={onClose}>
						{t('account.email.cancel')}
					</button>
					<BusyButton type="submit" className="button" isBusy={sending.isRunning}>
						{t('account.email.send')}
					</BusyButton>
				</div>
			</form>
		</Dialog>
	);
}
