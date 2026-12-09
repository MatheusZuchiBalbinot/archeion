import { useQuery, useQueryClient } from '@tanstack/react-query';
import { LibraryBig, Plus } from 'lucide-react';
import { useId, useState, type ChangeEvent, type FormEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { MAX_COLLECTION_NAME_LENGTH, type CollectionDto, type NodeDto } from '@archeion/shared';

import { describeApiError } from '@/api/describeApiError';
import { addToCollection, collectionsQuery, createCollection } from '@/api/drive/collectionsApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { queryStateOf } from '@/api/queryState';
import { useToast } from '@/components/toast/toastContext';
import BusyButton from '@/components/ui/BusyButton';
import QueryList from '@/components/ui/feedback/QueryList';
import Dialog from '@/components/ui/overlays/dialog/Dialog';
import { ICON_SIZE, NEW_COLLECTION_MARK } from '@/constants/archeion';
import itemDialogsStyles from '@/features/itemDialogs/itemDialogs.module.css';
import { useGoTo } from '@/features/items/data/useGoTo';
import { cx } from '@/lib/cx';
import dialogsStyles from '@/styles/modules/dialogs.module.css';

import styles from './CollectionPickerDialog.module.css';

type CollectionPickerDialogProps = {
	readonly nodes: ReadonlyArray<NodeDto>;
	readonly onClose: () => void;
};

/** One toast says how it went. */
export default function CollectionPickerDialog({ nodes, onClose }: CollectionPickerDialogProps): ReactElement {
	const { t } = useTranslation();
	const queryClient = useQueryClient();
	const { showToast } = useToast();
	const goTo = useGoTo();
	const nameId = useId();
	const [name, setName] = useState('');
	const [busyId, setBusyId] = useState<string | null>(null);
	const collectionsResult = useQuery(collectionsQuery);
	const collections = queryStateOf(collectionsResult);
	const canCreate = busyId === null && name.trim() !== '';
	const title =
		nodes.length === 1
			? t('collections.picker.title', { name: nodes[0]?.name ?? '' })
			: t('collections.picker.titleMany', { count: nodes.length });

	async function addTo(collection: Pick<CollectionDto, 'id' | 'name'>): Promise<void> {
		setBusyId(collection.id);

		const outcomes: boolean[] = [];

		// One after the other, as the other actions on several items do.
		for (const node of nodes) {
			const result = await addToCollection(collection.id, node.id);

			outcomes.push(result.ok);
		}

		const failed = outcomes.filter((isDone) => !isDone).length;

		await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.collections });
		setBusyId(null);
		onClose();
		report(collection, failed);
	}

	function report(collection: Pick<CollectionDto, 'id' | 'name'>, failed: number): void {
		const collectionName = collection.name;

		if (failed === 0) {
			const message = t('collections.toasts.added', { count: nodes.length, collection: collectionName });

			showToast({ tone: 'success', message, actions: [goTo.intoCollection(collection.id)] });

			return;
		}

		showToast({
			tone: 'error',
			message: t('collections.toasts.someFailed', { count: failed, collection: collectionName }),
		});
	}

	async function handleCreate(event: FormEvent<HTMLFormElement>): Promise<void> {
		event.preventDefault();

		const trimmed = name.trim();

		if (trimmed === '') {
			return;
		}

		setBusyId(NEW_COLLECTION_MARK);

		const created = await createCollection({ name: trimmed });

		if (!created.ok) {
			setBusyId(null);
			showToast({ tone: 'error', message: describeApiError(created.error, t) });

			return;
		}

		await addTo(created.data);
	}

	function handleNameChange(event: ChangeEvent<HTMLInputElement>): void {
		setName(event.target.value);
	}

	return (
		<Dialog title={title} onClose={onClose}>
			<QueryList state={collections} empty={<p className="muted">{t('collections.picker.none')}</p>}>
				{(items) => (
					<ul className={dialogsStyles.dialogList}>
						{items.map((collection) => (
							<li key={collection.id}>
								<BusyButton
									className={cx('button button-quiet', itemDialogsStyles.folderChoice, itemDialogsStyles.folderFound)}
									isBusy={busyId === collection.id}
									disabled={busyId !== null}
									onClick={() => void addTo(collection)}
								>
									<LibraryBig size={ICON_SIZE.md} aria-hidden="true" />
									<span className={itemDialogsStyles.folderFoundName}>{collection.name}</span>
									<span className={itemDialogsStyles.folderFoundWhere}>
										{t('collections.itemCount', { count: collection.itemCount })}
									</span>
								</BusyButton>
							</li>
						))}
					</ul>
				)}
			</QueryList>
			<form className={styles.collectionNew} onSubmit={(event) => void handleCreate(event)}>
				<div className="field">
					<label htmlFor={nameId}>{t('collections.picker.newLabel')}</label>
					<input
						id={nameId}
						type="text"
						value={name}
						maxLength={MAX_COLLECTION_NAME_LENGTH}
						autoComplete="off"
						onChange={handleNameChange}
					/>
				</div>
				<BusyButton
					type="submit"
					className="button button-secondary"
					isBusy={busyId === NEW_COLLECTION_MARK}
					disabled={!canCreate}
				>
					<Plus size={ICON_SIZE.md} aria-hidden="true" />
					{t('collections.picker.create')}
				</BusyButton>
			</form>
			<div className="dialog-actions">
				<button type="button" className="button button-secondary" onClick={onClose}>
					{t('folders.moveDialog.cancel')}
				</button>
			</div>
		</Dialog>
	);
}
