import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Images, LibraryBig, PencilLine, Trash2 } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import type { CollectionDto } from '@archeion/shared';

import { deleteCollection, listCollectionItems, listCollections } from '@/api/collectionsApi';
import { describeApiError } from '@/api/describeApiError';
import { QUERY_KEYS } from '@/api/queryKeys';
import AlbumShareDialog from '@/components/drive/AlbumShareDialog';
import CollectionNameDialog from '@/components/drive/CollectionNameDialog';
import LocatedView from '@/components/drive/LocatedView';
import StateMessage from '@/components/drive/StateMessage';
import { useToast } from '@/components/toast/toastContext';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import IconButton from '@/components/ui/IconButton';
import { ROUTES } from '@/constants/routes';

type CollectionViewProps = {
	readonly collectionId: string;
};

type CollectionDialog =
	{ type: 'edit'; collection: CollectionDto } | { type: 'delete'; collection: CollectionDto } | { type: 'album'; collection: CollectionDto };

/**
 * One collection: its items from all over the drive in the person's order, each with where it is,
 * its own description, and the way to share it as an album, edit it or delete it, which never
 * touches the items.
 */
// oxlint-disable-next-line complexity -- Over the limit before the limit came in: split it the next time it changes.
export default function CollectionView({ collectionId }: CollectionViewProps): ReactElement {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	const { showToast } = useToast();
	const [dialog, setDialog] = useState<CollectionDialog | null>(null);
	const collectionsQuery = useQuery({ queryKey: QUERY_KEYS.collections, queryFn: listCollections });
	const collections = collectionsQuery.data?.ok === true ? collectionsQuery.data.data.items : null;
	const collection = collections?.find((candidate) => candidate.id === collectionId) ?? null;
	const source = {
		queryKey: QUERY_KEYS.collectionItems(collectionId),
		fetchPage: (cursor: string | null) => listCollectionItems(collectionId, cursor),
	};

	async function handleDelete(target: CollectionDto): Promise<void> {
		const result = await deleteCollection(target.id);

		if (!result.ok) {
			showToast({ tone: 'error', message: describeApiError(result.error, t) });

			return;
		}

		setDialog(null);
		await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.collections });
		showToast({ tone: 'success', message: t('collections.toasts.deleted', { name: target.name }) });
		void navigate(ROUTES.home);
	}

	// Loaded, and not among the owner's: gone, or never theirs.
	if (collections !== null && collection === null) {
		return (
			<StateMessage
				icon={LibraryBig}
				title={t('collections.notFound')}
				text={t('collections.notFoundHint')}
				link={{ to: ROUTES.home, label: t('notFound.backHome') }}
			/>
		);
	}

	const headerActions =
		collection === null ? null : (
			<>
				<IconButton label={t('albums.share')} icon={Images} onClick={() => setDialog({ type: 'album', collection })} />
				<IconButton label={t('collections.edit')} icon={PencilLine} onClick={() => setDialog({ type: 'edit', collection })} />
				<IconButton label={t('collections.delete')} icon={Trash2} onClick={() => setDialog({ type: 'delete', collection })} />
			</>
		);

	return (
		<>
			<LocatedView
				eyebrow={t('collections.navSection')}
				title={collection?.name ?? ''}
				description={collection?.description ?? t('collections.description')}
				caption={collection?.name ?? t('collections.navSection')}
				source={source}
				extraColumns={['location']}
				empty={{ icon: LibraryBig, title: t('collections.empty'), text: t('collections.emptyHint') }}
				headerActions={headerActions}
				collection={collection === null ? undefined : { id: collection.id, name: collection.name, coverId: collection.coverId }}
			/>
			{dialog?.type === 'edit' && (
				<CollectionNameDialog mode={{ type: 'edit', collection: dialog.collection }} onDone={() => setDialog(null)} onClose={() => setDialog(null)} />
			)}
			{dialog?.type === 'album' && <AlbumShareDialog collection={dialog.collection} onClose={() => setDialog(null)} />}
			{dialog?.type === 'delete' && (
				<ConfirmDialog
					title={t('collections.confirmDelete.title', { name: dialog.collection.name })}
					confirmLabel={t('collections.confirmDelete.confirm')}
					onConfirm={() => handleDelete(dialog.collection)}
					onClose={() => setDialog(null)}
				>
					<p>{t('collections.confirmDelete.body')}</p>
				</ConfirmDialog>
			)}
		</>
	);
}
