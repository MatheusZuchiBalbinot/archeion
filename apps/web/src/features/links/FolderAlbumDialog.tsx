import { useQueryClient } from '@tanstack/react-query';
import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { CollectionDto, FolderDto } from '@archeion/shared';

import { describeApiError } from '@/api/describeApiError';
import { collectFolder } from '@/api/drive/collectionsApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { useToast } from '@/components/toast/toastContext';
import BusyButton from '@/components/ui/BusyButton';
import Dialog from '@/components/ui/overlays/dialog/Dialog';
import { STATUS } from '@/constants/archeion';

import AlbumShareDialog from './AlbumShareDialog';

type FolderAlbumDialogProps = {
	readonly folder: FolderDto;
	readonly onClose: () => void;
};

type AlbumState = { status: 'asking' } | { status: 'making' } | { status: 'made'; album: CollectionDto };

/**
 * An album is a collection: sharing a folder as one makes a collection of its files first, asked
 * before, since it stays among the collections and does not follow the folder afterwards.
 */
export default function FolderAlbumDialog({ folder, onClose }: FolderAlbumDialogProps): ReactElement {
	const { t } = useTranslation();
	const { showToast } = useToast();
	const queryClient = useQueryClient();
	const [state, setState] = useState<AlbumState>({ status: 'asking' });

	async function makeAlbum(): Promise<void> {
		setState({ status: 'making' });

		const result = await collectFolder(folder.id);

		if (!result.ok) {
			setState({ status: 'asking' });
			showToast({ tone: 'error', message: describeApiError(result.error, t) });

			return;
		}

		await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.collections });
		setState({ status: 'made', album: result.data });
	}

	if (state.status === STATUS.made) {
		return <AlbumShareDialog collection={state.album} onClose={onClose} />;
	}

	return (
		<Dialog title={t('albums.fromFolder.title', { name: folder.name })} onClose={onClose}>
			<p>{t('albums.fromFolder.text', { name: folder.name })}</p>
			<div className="dialog-actions">
				<button type="button" className="button button-secondary" onClick={onClose}>
					{t('albums.fromFolder.cancel')}
				</button>
				<BusyButton className="button" isBusy={state.status === STATUS.making} onClick={() => void makeAlbum()}>
					{t('albums.fromFolder.confirm')}
				</BusyButton>
			</div>
		</Dialog>
	);
}
