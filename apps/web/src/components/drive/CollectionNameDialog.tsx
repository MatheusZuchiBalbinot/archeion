import { useQueryClient } from '@tanstack/react-query';
import { useId, useState, type ChangeEvent, type FormEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { MAX_COLLECTION_DESCRIPTION_LENGTH, MAX_COLLECTION_NAME_LENGTH, type CollectionDto } from '@archeion/shared';

import { createCollection, updateCollection } from '@/api/collectionsApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { useToast } from '@/components/toast/toastContext';
import BusyButton from '@/components/ui/BusyButton';
import Dialog from '@/components/ui/Dialog';

// Making a collection, or editing one: the same name and description.
export type CollectionNameMode = { type: 'create' } | { type: 'edit'; collection: Pick<CollectionDto, 'id' | 'name' | 'description'> };

type CollectionNameDialogProps = {
	readonly mode: CollectionNameMode;
	readonly onDone: (collection: CollectionDto) => void;
	readonly onClose: () => void;
};

/**
 * The name of a new collection, or a new name for one, with an optional description for its page
 * and its album. A failure the person can fix (the limit of collections) shows under the field.
 */
export default function CollectionNameDialog({ mode, onDone, onClose }: CollectionNameDialogProps): ReactElement {
	const { t } = useTranslation();
	const queryClient = useQueryClient();
	const { showToast } = useToast();
	const inputId = useId();
	const descriptionId = useId();
	const errorId = useId();
	const [name, setName] = useState(mode.type === 'edit' ? mode.collection.name : '');
	const [description, setDescription] = useState(mode.type === 'edit' ? (mode.collection.description ?? '') : '');
	const [error, setError] = useState<string | null>(null);
	const [isSaving, setIsSaving] = useState(false);
	const trimmed = name.trim();
	const title =
		mode.type === 'edit' ? t('collections.nameDialog.editTitle', { name: mode.collection.name }) : t('collections.nameDialog.createTitle');

	async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
		event.preventDefault();

		if (trimmed === '') {
			setError(t('collections.errors.emptyName'));

			return;
		}

		setIsSaving(true);

		const request = { name: trimmed, description: description.trim() === '' ? null : description.trim() };
		const result = mode.type === 'edit' ? await updateCollection(mode.collection.id, request) : await createCollection(request);

		setIsSaving(false);

		if (!result.ok) {
			const errorKey = result.error === 'collection_limit_reached' ? 'collections.errors.limit' : 'folders.errors.generic';

			setError(t(errorKey));

			return;
		}

		const doneKey = mode.type === 'edit' ? 'collections.toasts.edited' : 'collections.toasts.created';

		await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.collections });
		showToast({ tone: 'success', message: t(doneKey, { name: result.data.name }) });
		onDone(result.data);
	}

	function handleChange(event: ChangeEvent<HTMLInputElement>): void {
		setName(event.target.value);
		setError(null);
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
					<BusyButton type="submit" className="button" isBusy={isSaving}>
						{mode.type === 'edit' ? t('collections.nameDialog.save') : t('collections.nameDialog.create')}
					</BusyButton>
				</div>
			</form>
		</Dialog>
	);
}
