import { useRef, useState, type FormEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { PasswordChangeRequest } from '@archeion/shared';

import { changePassword } from '@/api/account/authApi';
import { describeApiError } from '@/api/describeApiError';
import { QUERY_KEYS } from '@/api/queryKeys';
import { useApiMutation } from '@/api/useApiMutation';
import { useToast } from '@/components/toast/toastContext';
import BusyButton from '@/components/ui/BusyButton';
import Dialog from '@/components/ui/overlays/dialog/Dialog';
import { API_ERROR_CODE, FAILURE_DISPLAY, TONE } from '@/constants/archeion';
import { newPasswordProblemOf } from '@/features/auth/domain/credentialChecks';
import { newPasswordErrorText, newPasswordHint } from '@/features/auth/fields/credentialErrors';
import PasswordField from '@/features/auth/fields/PasswordField';
import { toLanguage } from '@/i18n/i18n';

type ChangePasswordDialogProps = {
	readonly email: string;
	readonly onClose: () => void;
};

type FieldErrors = { readonly current: string | null; readonly next: string | null };

const NO_ERRORS: FieldErrors = { current: null, next: null };
// The other sessions end, and the trail gains a line.
const CHANGED_WITH_PASSWORD = [QUERY_KEYS.sessions, QUERY_KEYS.securityEvents];

/**
 * The current password and a new one. The other sessions end with the change, since a password
 * someone else learned is the usual reason for it; this one stays open.
 */
export default function ChangePasswordDialog({ email, onClose }: ChangePasswordDialogProps): ReactElement {
	const { t, i18n } = useTranslation();
	const { showToast } = useToast();
	const currentRef = useRef<HTMLInputElement>(null);
	const nextRef = useRef<HTMLInputElement>(null);
	const [currentPassword, setCurrentPassword] = useState('');
	const [newPassword, setNewPassword] = useState('');
	const [errors, setErrors] = useState<FieldErrors>(NO_ERRORS);
	const saving = useApiMutation({ call: changePassword, invalidates: CHANGED_WITH_PASSWORD, failureDisplay: FAILURE_DISPLAY.custom });

	function showErrors(fieldErrors: FieldErrors): void {
		setErrors(fieldErrors);
		(fieldErrors.current === null ? nextRef : currentRef).current?.focus();
	}

	async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
		event.preventDefault();

		const fieldErrors: FieldErrors = {
			current: currentPassword === '' ? t('auth.passwordMissing') : null,
			next: newPasswordErrorText(newPasswordProblemOf(newPassword), t),
		};
		const hasErrors = fieldErrors.current !== null || fieldErrors.next !== null;

		if (hasErrors) {
			showErrors(fieldErrors);

			return;
		}

		const request: PasswordChangeRequest = { currentPassword, newPassword, language: toLanguage(i18n.resolvedLanguage) };
		const result = await saving.run(request);

		if (result.ok) {
			showToast({ tone: TONE.success, message: t('account.password.changed') });
			onClose();

			return;
		}

		if (result.error === API_ERROR_CODE.invalid_credentials) {
			setCurrentPassword('');
			showErrors({ current: t('account.password.wrong'), next: null });

			return;
		}

		if (result.error === API_ERROR_CODE.password_too_weak) {
			showErrors({ current: null, next: describeApiError(result.error, t) });

			return;
		}

		setErrors(NO_ERRORS);
		showToast({ tone: TONE.error, message: describeApiError(result.error, t) });
	}

	return (
		<Dialog title={t('account.password.dialogTitle')} onClose={onClose}>
			<form onSubmit={(event) => void handleSubmit(event)} noValidate>
				{/* For the password manager: the account whose password changes, never shown. */}
				<input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
				<PasswordField
					ref={currentRef}
					label={t('auth.currentPassword')}
					value={currentPassword}
					error={errors.current}
					autoComplete="current-password"
					onChange={setCurrentPassword}
				/>
				<PasswordField
					ref={nextRef}
					label={t('auth.newPassword')}
					value={newPassword}
					error={errors.next}
					hint={newPasswordHint(t)}
					autoComplete="new-password"
					onChange={setNewPassword}
				/>
				<div className="dialog-actions">
					<button type="button" className="button button-secondary" onClick={onClose}>
						{t('account.password.cancel')}
					</button>
					<BusyButton type="submit" className="button" isBusy={saving.isRunning}>
						{t('account.password.save')}
					</BusyButton>
				</div>
			</form>
		</Dialog>
	);
}
