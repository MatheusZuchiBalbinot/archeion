import { useQuery, useQueryClient } from '@tanstack/react-query';
import { LibraryBig, Plus } from 'lucide-react';
import { useId, useState, type ChangeEvent, type FormEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { MAX_COLLECTION_NAME_LENGTH, type CollectionDto, type NodeDto } from '@archeion/shared';

import { addToCollection, createCollection, listCollections } from '@/api/collectionsApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { queryStateOf } from '@/api/queryState';
import { useToast } from '@/components/toast/toastContext';
import BusyButton from '@/components/ui/BusyButton';
import Dialog from '@/components/ui/Dialog';
import InlineStatus from '@/components/ui/InlineStatus';

type CollectionPickerDialogProps = {
	readonly nodes: ReadonlyArray<NodeDto>;
	readonly onClose: () => void;
};

const ICON_SIZE = 16;

/**
 * Puts the chosen items into one of the owner's collections, or into a new one named here. One
 * request per item, as the other actions on several items do; one toast says how it went.
 */
export default function CollectionPickerDialog({ nodes, onClose }: CollectionPickerDialogProps): ReactElement {
	const { t } = useTranslation();
	const queryClient = useQueryClient();
	const { showToast } = useToast();
	const nameId = useId();
	const [name, setName] = useState('');
	const [busyId, setBusyId] = useState<string | null>(null);
	const collectionsQuery = useQuery({ queryKey: QUERY_KEYS.collections, queryFn: listCollections });
	const collections = queryStateOf(collectionsQuery);
	const canCreate = busyId === null && name.trim() !== '';
	const title =
		nodes.length === 1 ? t('collections.picker.title', { name: nodes[0]?.name ?? '' }) : t('collections.picker.titleMany', { count: nodes.length });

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
		report(collection.name, failed);
	}

	function report(collectionName: string, failed: number): void {
		if (failed === 0) {
			showToast({ tone: 'success', message: t('collections.toasts.added', { count: nodes.length, collection: collectionName }) });

			return;
		}

		showToast({ tone: 'error', message: t('collections.toasts.someFailed', { count: failed, collection: collectionName }) });
	}

	async function handleCreate(event: FormEvent<HTMLFormElement>): Promise<void> {
		event.preventDefault();

		const trimmed = name.trim();

		if (trimmed === '') {
			return;
		}

		setBusyId('new');

		const created = await createCollection({ name: trimmed });

		if (!created.ok) {
			const messageKey = created.error === 'collection_limit_reached' ? 'collections.errors.limit' : 'folders.errors.generic';

			setBusyId(null);
			showToast({ tone: 'error', message: t(messageKey) });

			return;
		}

		await addTo(created.data);
	}

	function handleNameChange(event: ChangeEvent<HTMLInputElement>): void {
		setName(event.target.value);
	}

	return (
		<Dialog title={title} onClose={onClose}>
			{collections.status !== 'ready' && <InlineStatus state={collections} />}
			{collections.status === 'ready' && collections.data.items.length === 0 && <p className="muted">{t('collections.picker.none')}</p>}
			{collections.status === 'ready' && collections.data.items.length > 0 && (
				<ul className="dialog-list">
					{collections.data.items.map((collection) => (
						<li key={collection.id}>
							<BusyButton
								className="button button-quiet folder-choice folder-found"
								isBusy={busyId === collection.id}
								disabled={busyId !== null}
								onClick={() => void addTo(collection)}
							>
								<LibraryBig size={ICON_SIZE} aria-hidden="true" />
								<span className="folder-found-name">{collection.name}</span>
								<span className="folder-found-where">{t('collections.itemCount', { count: collection.itemCount })}</span>
							</BusyButton>
						</li>
					))}
				</ul>
			)}
			<form className="collection-new" onSubmit={(event) => void handleCreate(event)}>
				<div className="field">
					<label htmlFor={nameId}>{t('collections.picker.newLabel')}</label>
					<input id={nameId} type="text" value={name} maxLength={MAX_COLLECTION_NAME_LENGTH} autoComplete="off" onChange={handleNameChange} />
				</div>
				<BusyButton type="submit" className="button button-secondary" isBusy={busyId === 'new'} disabled={!canCreate}>
					<Plus size={ICON_SIZE} aria-hidden="true" />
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
