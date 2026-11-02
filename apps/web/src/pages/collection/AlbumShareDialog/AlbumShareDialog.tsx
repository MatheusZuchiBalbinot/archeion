import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { AlbumLinkDto, CreateAlbumLinkRequest } from '@archeion/shared';

import { createAlbumLink, listAlbumLinks, revokeAlbumLink } from '@/api/albumsApi';
import { describeApiError } from '@/api/describeApiError';
import { QUERY_KEYS } from '@/api/queryKeys';
import { queryStateOf } from '@/api/queryState';
import ActiveLinkList from '@/components/links/ActiveLinkList/ActiveLinkList';
import CreatedLink from '@/components/links/CreatedLink/CreatedLink';
import LinkForm, { type LinkFormValues } from '@/components/links/LinkForm/LinkForm';
import { useToast } from '@/components/toast/toastContext/toastContext';
import ConfirmDialog from '@/components/ui/ConfirmDialog/ConfirmDialog';
import Dialog from '@/components/ui/Dialog/Dialog';
import { albumRoute } from '@/constants/routes';

type AlbumShareDialogProps = {
	readonly collection: { readonly id: string; readonly name: string };
	readonly onClose: () => void;
};

/**
 * Shares a collection as an album: a link to a page with its files, the photos as a gallery, for
 * anyone who has it until it expires. The link shows once; the working ones are listed with how
 * many times they were opened, and each can be revoked.
 */
export default function AlbumShareDialog({ collection, onClose }: AlbumShareDialogProps): ReactElement {
	const { t, i18n } = useTranslation();
	const { showToast } = useToast();
	const queryClient = useQueryClient();
	const [createdUrl, setCreatedUrl] = useState<string | null>(null);
	const [revoking, setRevoking] = useState<AlbumLinkDto | null>(null);
	const links = useQuery({ queryKey: QUERY_KEYS.albumLinks(collection.id), queryFn: () => listAlbumLinks(collection.id) });
	const linkState = queryStateOf(links);
	const dateFormat = new Intl.DateTimeFormat(i18n.resolvedLanguage ?? i18n.language, { dateStyle: 'short', timeStyle: 'short' });

	async function refreshLinks(): Promise<void> {
		await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.albumLinks(collection.id) });
	}

	async function create(values: LinkFormValues): Promise<void> {
		const request: CreateAlbumLinkRequest = { expiresInSeconds: values.expiresInSeconds, password: values.password };
		const result = await createAlbumLink(collection.id, request);

		if (!result.ok) {
			const message = result.error === 'share_link_limit_reached' ? t('albums.errors.limitReached') : describeApiError(result.error, t);

			showToast({ tone: 'error', message });

			return;
		}

		setCreatedUrl(`${window.location.origin}${albumRoute(result.data.token)}`);
		await refreshLinks();
	}

	async function revoke(link: AlbumLinkDto): Promise<void> {
		const result = await revokeAlbumLink(link.id);

		setRevoking(null);
		showToast(result.ok ? { tone: 'success', message: t('shares.toasts.revoked') } : { tone: 'error', message: describeApiError(result.error, t) });
		await refreshLinks();
	}

	function formatExpiry(link: AlbumLinkDto): string {
		return dateFormat.format(new Date(link.expiresAt));
	}

	return (
		<>
			<Dialog title={t('albums.dialog.title', { name: collection.name })} onClose={onClose}>
				<p className="dialog-lead">{t('albums.dialog.lead')}</p>
				<LinkForm limitLabel="" limits={[]} onCreate={create} />
				{createdUrl !== null && <CreatedLink url={createdUrl} name={collection.name} />}
				<ActiveLinkList
					state={linkState}
					emptyText={t('albums.dialog.none')}
					expiryOf={formatExpiry}
					usageOf={(link) => t('albums.dialog.opened', { count: link.accessCount })}
					onRevoke={setRevoking}
				/>
				<div className="dialog-actions">
					<button type="button" className="button button-secondary" onClick={onClose}>
						{t('shares.dialog.close')}
					</button>
				</div>
			</Dialog>
			{revoking !== null && (
				<ConfirmDialog
					title={t('shares.revokeConfirm.title')}
					confirmLabel={t('shares.revokeConfirm.confirm')}
					onConfirm={() => revoke(revoking)}
					onClose={() => setRevoking(null)}
				>
					<p>{t('albums.revokeText', { name: collection.name, date: formatExpiry(revoking) })}</p>
				</ConfirmDialog>
			)}
		</>
	);
}
