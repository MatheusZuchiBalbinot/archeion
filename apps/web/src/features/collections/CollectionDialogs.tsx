import { useQueryClient } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import type { CollectionDto } from '@archeion/shared';

import { describeApiError } from '@/api/describeApiError';
import { deleteCollection } from '@/api/drive/collectionsApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { useToast } from '@/components/toast/toastContext';
import ConfirmDialog from '@/components/ui/overlays/confirmDialog/ConfirmDialog';
import { DIALOG, ROUTES } from '@/constants/archeion';
import CollectionNameDialog from '@/features/itemDialogs/CollectionNameDialog';
import AlbumShareDialog from '@/features/links/AlbumShareDialog';
import { assertUnreachable } from '@/lib/assertUnreachable';

export type CollectionDialog =
	| { type: 'edit'; collection: CollectionDto }
	| { type: 'delete'; collection: CollectionDto }
	| { type: 'album'; collection: CollectionDto };

type CollectionDialogsProps = {
	readonly dialog: CollectionDialog;
	readonly onClose: () => void;
};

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
		case DIALOG.edit:
			return (
				<CollectionNameDialog
					mode={{ type: 'edit', collection: dialog.collection }}
					onDone={onClose}
					onClose={onClose}
				/>
			);
		case DIALOG.album:
			return <AlbumShareDialog collection={dialog.collection} onClose={onClose} />;
		case DIALOG.delete:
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
