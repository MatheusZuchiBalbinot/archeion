import type { TFunction } from 'i18next';
import { useId, useState, type ChangeEvent, type FormEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { MAX_COLLECTION_DESCRIPTION_LENGTH, MAX_COLLECTION_NAME_LENGTH, type CollectionDto, type CollectionRequest } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { describeApiError } from '@/api/describeApiError';
import { createCollection, updateCollection } from '@/api/drive/collectionsApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { useApiMutation, type MutationState } from '@/api/useApiMutation';
import { useToast } from '@/components/toast/toastContext';
import BusyButton from '@/components/ui/BusyButton';
import Dialog from '@/components/ui/overlays/dialog/Dialog';
import { DIALOG, STATUS } from '@/constants/archeion';

// Making a collection, or editing one: the same name and description.
export type CollectionNameMode = { type: 'create' } | { type: 'edit'; collection: Pick<CollectionDto, 'id' | 'name' | 'description'> };

type CollectionNameDialogProps = {
	readonly mode: CollectionNameMode;
	readonly onDone: (collection: CollectionDto) => void;
	readonly onClose: () => void;
};

/**
 * A failure the person can fix (the limit of collections) shows under the field.
 */
export default function CollectionNameDialog({ mode, onDone, onClose }: CollectionNameDialogProps): ReactElement {
	const { t } = useTranslation();
	const { showToast } = useToast();
	const inputId = useId();
	const descriptionId = useId();
	const errorId = useId();
	const [name, setName] = useState(mode.type === DIALOG.edit ? mode.collection.name : '');
	const [description, setDescription] = useState(mode.type === DIALOG.edit ? (mode.collection.description ?? '') : '');
	const saving = useApiMutation({ call: save, invalidates: [QUERY_KEYS.collections], failureDisplay: 'inline' });
	const trimmed = name.trim();
	const error = errorOf(saving.state, t);
	// Nothing to send: no name yet, or, editing, the name and the description it already has.
	const isUnchanged = mode.type === DIALOG.edit && trimmed === mode.collection.name && description.trim() === (mode.collection.description ?? '');
	const isPointless = trimmed === '' || isUnchanged;
	const title =
		mode.type === DIALOG.edit ? t('collections.nameDialog.editTitle', { name: mode.collection.name }) : t('collections.nameDialog.createTitle');

	function save(request: CollectionRequest): Promise<ApiResult<CollectionDto>> {
		return mode.type === DIALOG.edit ? updateCollection(mode.collection.id, request) : createCollection(request);
	}

	async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
		event.preventDefault();

		if (isPointless) {
			return;
		}

		const trimmedDescription = description.trim();
		const request: CollectionRequest = { name: trimmed, description: trimmedDescription === '' ? null : trimmedDescription };
		const result = await saving.run(request);

		if (!result.ok) {
			return;
		}

		const doneKey = mode.type === DIALOG.edit ? 'collections.toasts.edited' : 'collections.toasts.created';

		showToast({ tone: 'success', message: t(doneKey, { name: result.data.name }) });
		onDone(result.data);
	}

	function handleChange(event: ChangeEvent<HTMLInputElement>): void {
		setName(event.target.value);
		saving.reset();
	}

	return (
		<Dialog title={title} onClose={onClose}>
			<form onSubmit={(event) => void handleSubmit(event)} noValidate>
				<div className="field">
					<label htmlFor={inputId}>{t('collections.nameDialog.label')}</label>
					<input
						id={inputId}
						type="text"
						value={name}
						maxLength={MAX_COLLECTION_NAME_LENGTH}
						autoComplete="off"
						aria-invalid={error === null ? undefined : true}
						aria-describedby={error === null ? undefined : errorId}
						onChange={handleChange}
					/>
					{error !== null && (
						<p id={errorId} className="error-text">
							{error}
						</p>
					)}
				</div>
				<div className="field">
					<label htmlFor={descriptionId}>{t('collections.nameDialog.descriptionLabel')}</label>
					<textarea
						id={descriptionId}
						value={description}
						maxLength={MAX_COLLECTION_DESCRIPTION_LENGTH}
						rows={3}
						onChange={(event) => setDescription(event.target.value)}
					/>
				</div>
				<div className="dialog-actions">
					<button type="button" className="button button-secondary" onClick={onClose}>
						{t('folders.moveDialog.cancel')}
					</button>
					<BusyButton type="submit" className="button" disabled={isPointless} isBusy={saving.isRunning}>
						{mode.type === DIALOG.edit ? t('collections.nameDialog.save') : t('collections.nameDialog.create')}
					</BusyButton>
				</div>
			</form>
		</Dialog>
	);
}

function errorOf(saving: MutationState, t: TFunction): string | null {
	if (saving.status === STATUS.failed) {
		return describeApiError(saving.code, t);
	}

	return null;
}
