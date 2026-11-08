import { useQuery } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { AlbumLinkDto, CollectionId, CreateAlbumLinkRequest } from '@archeion/shared';

import { albumLinksQuery, createAlbumLink, revokeAlbumLink } from '@/api/links/albumsApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { queryStateOf } from '@/api/queryState';
import ConfirmDialog from '@/components/ui/overlays/confirmDialog/ConfirmDialog';
import Dialog from '@/components/ui/overlays/dialog/Dialog';
import { albumRoute } from '@/constants/archeion';
import ActiveLinkList from '@/features/links/activeLinkList/ActiveLinkList';
import CreatedLink from '@/features/links/createdLink/CreatedLink';
import LinkForm, { type LinkFormValues } from '@/features/links/linkForm/LinkForm';
import { useLinkLifecycle, type LinkLifecycleOptions } from '@/features/links/useLinkLifecycle';
import { dateTimeFormat, localeOf } from '@/lib/locale';
import dialogsStyles from '@/styles/modules/dialogs.module.css';

type AlbumShareDialogProps = {
	readonly collection: { readonly id: CollectionId; readonly name: string };
	readonly onClose: () => void;
};

export default function AlbumShareDialog({ collection, onClose }: AlbumShareDialogProps): ReactElement {
	const { t, i18n } = useTranslation();
	const links = useQuery(albumLinksQuery(collection.id));
	const lifecycleOptions: LinkLifecycleOptions<AlbumLinkDto, CreateAlbumLinkRequest> = {
		create: (request) => createAlbumLink(collection.id, request),
		revoke: revokeAlbumLink,
		invalidates: [QUERY_KEYS.albumLinks(collection.id), QUERY_KEYS.activeLinks],
		routeOf: albumRoute,
		limitReachedText: t('albums.errors.limitReached'),
	};
	const lifecycle = useLinkLifecycle(lifecycleOptions);
	const linkState = queryStateOf(links);
	const dateFormat = dateTimeFormat(localeOf(i18n), { dateStyle: 'short', timeStyle: 'short' });

	async function create(values: LinkFormValues): Promise<void> {
		const request: CreateAlbumLinkRequest = { expiresInSeconds: values.expiresInSeconds, password: values.password };

		await lifecycle.create(request);
	}

	function formatExpiry(link: AlbumLinkDto): string {
		return dateFormat.format(new Date(link.expiresAt));
	}

	return (
		<>
			<Dialog title={t('albums.dialog.title', { name: collection.name })} onClose={onClose}>
				<p className={dialogsStyles.dialogLead}>{t('albums.dialog.lead')}</p>
				<LinkForm limitLabel="" limits={[]} onCreate={create} />
				{lifecycle.createdUrl !== null && <CreatedLink url={lifecycle.createdUrl} name={collection.name} />}
				<ActiveLinkList
					state={linkState}
					emptyText={t('albums.dialog.none')}
					expiryOf={formatExpiry}
					usageOf={(link) => t('albums.dialog.opened', { count: link.accessCount })}
					onRevoke={lifecycle.askToRevoke}
				/>
				<div className="dialog-actions">
					<button type="button" className="button button-secondary" onClick={onClose}>
						{t('shares.dialog.close')}
					</button>
				</div>
			</Dialog>
			{lifecycle.revoking !== null && (
				<ConfirmDialog
					title={t('shares.revokeConfirm.title')}
					confirmLabel={t('shares.revokeConfirm.confirm')}
					onConfirm={lifecycle.revoke}
					onClose={() => lifecycle.askToRevoke(null)}
				>
					<p>{t('albums.revokeText', { name: collection.name, date: formatExpiry(lifecycle.revoking) })}</p>
				</ConfirmDialog>
			)}
		</>
	);
}
