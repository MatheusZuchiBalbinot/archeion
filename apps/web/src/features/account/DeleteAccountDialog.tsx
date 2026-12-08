import { TriangleAlert } from 'lucide-react';
import { useId, useRef, useState, type ChangeEvent, type FormEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { deleteAccount } from '@/api/account/sessionApi';
import { describeApiError } from '@/api/describeApiError';
import { useToast } from '@/components/toast/toastContext';
import BusyButton from '@/components/ui/BusyButton';
import Dialog from '@/components/ui/overlays/dialog/Dialog';
import { API_ERROR_CODE, ICON_SIZE, STATUS } from '@/constants/archeion';
import { useReauthenticationPrompt } from '@/features/session/useReauthenticationPrompt';

type DeleteAccountDialogProps = {
	readonly email: string;
	// The account is gone and its session with it: where the person goes from here.
	readonly onDeleted: () => Promise<void>;
	readonly onClose: () => void;
};

type FormState = { status: 'editing'; hasMismatch: boolean } | { status: 'deleting' };

/**
 * Nothing comes back from this, so the account's email is typed again first; the API checks it too.
 */
export default function DeleteAccountDialog({ email, onDeleted, onClose }: DeleteAccountDialogProps): ReactElement {
	const { t } = useTranslation();
	const { showToast } = useToast();
	const promptReauthentication = useReauthenticationPrompt();
	const inputRef = useRef<HTMLInputElement>(null);
	const inputId = useId();
	const errorId = useId();
	const [confirmation, setConfirmation] = useState('');
	// The button waits for the email typed again: until then there is nothing to confirm.
	const isConfirmed = confirmation.trim().toLowerCase() === email.toLowerCase();
	const [formState, setFormState] = useState<FormState>({ status: 'editing', hasMismatch: false });
	const hasMismatch = formState.status === STATUS.editing && formState.hasMismatch;

	function handleChange(event: ChangeEvent<HTMLInputElement>): void {
		setConfirmation(event.target.value);
	}

	function showMismatch(): void {
		setFormState({ status: 'editing', hasMismatch: true });
		inputRef.current?.focus();
	}

	async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
		event.preventDefault();

		if (!isConfirmed) {
			return;
		}

		setFormState({ status: 'deleting' });

		const result = await deleteAccount({ confirmation });

		if (result.ok) {
			await onDeleted();

			return;
		}

		if (result.error === API_ERROR_CODE.account_confirmation_mismatch) {
			showMismatch();

			return;
		}

		setFormState({ status: 'editing', hasMismatch: false });

		if (result.error === API_ERROR_CODE.reauthentication_required) {
			promptReauthentication();

			return;
		}

		showToast({ tone: 'error', message: describeApiError(result.error, t) });
	}

	return (
		<Dialog title={t('session.deleteAccount.title')} onClose={onClose}>
			<form onSubmit={(event) => void handleSubmit(event)} noValidate>
				{/* The warning of every confirmation that cannot be undone, with the field under its words. */}
				<div className="confirm-body">
					<span className="confirm-icon" aria-hidden="true">
						<TriangleAlert size={ICON_SIZE.xl} />
					</span>
					<div className="confirm-text">
						<p>{t('session.deleteAccount.text', { email })}</p>
						<div className="field">
							<label htmlFor={inputId}>{t('session.deleteAccount.label')}</label>
							<input
								ref={inputRef}
								id={inputId}
								type="email"
								autoComplete="off"
								value={confirmation}
								onChange={handleChange}
								aria-invalid={hasMismatch}
								aria-describedby={hasMismatch ? errorId : undefined}
							/>
							{hasMismatch && (
								<p id={errorId} className="error-text">
									{t('session.deleteAccount.mismatch')}
								</p>
							)}
						</div>
					</div>
				</div>
				<div className="dialog-actions">
					<button type="button" className="button button-secondary" onClick={onClose}>
						{t('session.deleteAccount.cancel')}
					</button>
					<BusyButton type="submit" className="button button-danger" disabled={!isConfirmed} isBusy={formState.status === STATUS.deleting}>
						{t('session.deleteAccount.confirm')}
					</BusyButton>
				</div>
			</form>
		</Dialog>
	);
}
