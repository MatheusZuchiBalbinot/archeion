import { useId, useRef, useState, type ChangeEvent, type FormEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { MAX_NODE_NAME_LENGTH, nodeNameSchema, type NodeName } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { describeApiError } from '@/api/describeApiError';
import { useToast } from '@/components/toast/toastContext/toastContext';
import BusyButton from '@/components/ui/BusyButton/BusyButton';
import Dialog from '@/components/ui/Dialog/Dialog';

import { describeFieldError } from '../folderErrors/folderErrors';

type NameDialogProps = {
	readonly title: string;
	readonly submitLabel: string;
	readonly initialName: string;
	// Resolves once the API answered; on success the parent closes the dialog.
	readonly onSubmit: (name: NodeName) => Promise<ApiResult<unknown>>;
	readonly onClose: () => void;
};

type FormState = { status: 'editing'; error: string | null } | { status: 'submitting' };

/**
 * The name form shared by "new folder" and "rename" (of a folder or a file): checks the name with the same rules as the
 * API, and shows a conflict next to the field.
 */
export default function NameDialog({ title, submitLabel, initialName, onSubmit, onClose }: NameDialogProps): ReactElement {
	const { t } = useTranslation();
	const { showToast } = useToast();
	const inputRef = useRef<HTMLInputElement>(null);
	const inputId = useId();
	const errorId = useId();
	const [name, setName] = useState(initialName);
	const [formState, setFormState] = useState<FormState>({ status: 'editing', error: null });
	const error = formState.status === 'editing' ? formState.error : null;
	const hasError = error !== null;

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
					<BusyButton type="submit" className="button" isBusy={formState.status === 'submitting'}>
						{submitLabel}
					</BusyButton>
				</div>
			</form>
		</Dialog>
	);
}
