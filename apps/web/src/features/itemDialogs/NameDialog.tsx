import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { MAX_NODE_NAME_LENGTH, nodeNameSchema, type NodeName } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { describeApiError } from '@/api/describeApiError';
import { useToast } from '@/components/toast/toastContext';
import BusyButton from '@/components/ui/BusyButton';
import Dialog from '@/components/ui/overlays/dialog/Dialog';
import { STATUS } from '@/constants/archeion';

import { describeFieldError } from './folderErrors';

type NameDialogProps = {
	readonly title: string;
	readonly submitLabel: string;
	readonly initialName: string;
	// The name the item already has, which submitted again would change nothing; null for a new one.
	readonly currentName: string | null;
	// The name is selected from its start to here when the dialog opens: typing replaces it.
	readonly selectionEnd: number;
	// Resolves once the API answered; on success the parent closes the dialog.
	readonly onSubmit: (name: NodeName) => Promise<ApiResult<unknown>>;
	readonly onClose: () => void;
};

type FormState = { status: 'editing'; error: string | null } | { status: 'submitting' };

/** The same rules as the API. */
export default function NameDialog({
	title,
	submitLabel,
	initialName,
	currentName,
	selectionEnd,
	onSubmit,
	onClose,
}: NameDialogProps): ReactElement {
	const { t } = useTranslation();
	const { showToast } = useToast();
	const inputRef = useRef<HTMLInputElement>(null);
	const inputId = useId();
	const errorId = useId();
	const [name, setName] = useState(initialName);
	// Nothing to send: no name yet, or the one it already has.
	const isPointless = name.trim() === '' || name === currentName;
	const [formState, setFormState] = useState<FormState>({ status: 'editing', error: null });
	const error = formState.status === STATUS.editing ? formState.error : null;
	const hasError = error !== null;

	// After the dialog's own effect, which moves focus into the field.
	useEffect(() => {
		inputRef.current?.setSelectionRange(0, selectionEnd);
	}, [selectionEnd]);

	function handleChange(event: ChangeEvent<HTMLInputElement>): void {
		setName(event.target.value);
	}

	function showFieldError(message: string): void {
		setFormState({ status: 'editing', error: message });
		inputRef.current?.focus();
	}

	async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
		event.preventDefault();

		const parsed = nodeNameSchema.safeParse(name);

		if (!parsed.success) {
			showFieldError(t('folders.errors.invalidName'));

			return;
		}

		setFormState({ status: 'submitting' });

		const result = await onSubmit(parsed.data);

		if (result.ok) {
			return;
		}

		const fieldError = describeFieldError(result.error, t);

		if (fieldError !== null) {
			showFieldError(fieldError);

			return;
		}

		setFormState({ status: 'editing', error: null });
		showToast({ tone: 'error', message: describeApiError(result.error, t) });
	}

	return (
		<Dialog title={title} onClose={onClose}>
			<form onSubmit={(event) => void handleSubmit(event)} noValidate>
				<div className="field">
					<label htmlFor={inputId}>{t('folders.nameDialog.nameLabel')}</label>
					<input
						ref={inputRef}
						id={inputId}
						type="text"
						autoComplete="off"
						maxLength={MAX_NODE_NAME_LENGTH}
						value={name}
						onChange={handleChange}
						aria-invalid={hasError}
						aria-describedby={hasError ? errorId : undefined}
					/>
					{hasError && (
						<p id={errorId} className="error-text">
							{error}
						</p>
					)}
				</div>
				<div className="dialog-actions">
					<button type="button" className="button button-secondary" onClick={onClose}>
						{t('folders.nameDialog.cancel')}
					</button>
					<BusyButton
						type="submit"
						className="button"
						disabled={isPointless}
						isBusy={formState.status === STATUS.submitting}
					>
						{submitLabel}
					</BusyButton>
				</div>
			</form>
		</Dialog>
	);
}
