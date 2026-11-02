import { useQueryClient } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import type { CollectionDto } from '@archeion/shared';

import { deleteCollection } from '@/api/collectionsApi';
import { describeApiError } from '@/api/describeApiError';
import { QUERY_KEYS } from '@/api/queryKeys';
import CollectionNameDialog from '@/components/nodeDialogs/CollectionNameDialog/CollectionNameDialog';
import { useToast } from '@/components/toast/toastContext/toastContext';
import ConfirmDialog from '@/components/ui/ConfirmDialog/ConfirmDialog';
import { ROUTES } from '@/constants/routes';
import { assertUnreachable } from '@/lib/assertUnreachable';

import AlbumShareDialog from '../AlbumShareDialog/AlbumShareDialog';

export type CollectionDialog =
	{ type: 'edit'; collection: CollectionDto } | { type: 'delete'; collection: CollectionDto } | { type: 'album'; collection: CollectionDto };

type CollectionDialogsProps = {
	readonly dialog: CollectionDialog;
	readonly onClose: () => void;
};

/**
 * The dialog open over a collection: sharing it as an album, editing it, or deleting it, which
 * never touches its items and goes back home.
 */
export default function CollectionDialogs({ dialog, onClose }: CollectionDialogsProps): ReactElement {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	const { showToast } = useToast();

	async function handleDelete(target: CollectionDto): Promise<void> {
		const result = await deleteCollection(target.id);

		if (!result.ok) {
			showToast({ tone: 'error', message: describeApiError(result.error, t) });

			return;
		}

		onClose();
		await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.collections });
		showToast({ tone: 'success', message: t('collections.toasts.deleted', { name: target.name }) });
		void navigate(ROUTES.home);
	}

	switch (dialog.type) {
		case 'edit':
			return <CollectionNameDialog mode={{ type: 'edit', collection: dialog.collection }} onDone={onClose} onClose={onClose} />;
		case 'album':
			return <AlbumShareDialog collection={dialog.collection} onClose={onClose} />;
		case 'delete':
			return (
				<ConfirmDialog
					title={t('collections.confirmDelete.title', { name: dialog.collection.name })}
					confirmLabel={t('collections.confirmDelete.confirm')}
					onConfirm={() => handleDelete(dialog.collection)}
					onClose={onClose}
				>
					<p>{t('collections.confirmDelete.body')}</p>
				</ConfirmDialog>
			);
		default:
			return assertUnreachable(dialog);
	}
}
