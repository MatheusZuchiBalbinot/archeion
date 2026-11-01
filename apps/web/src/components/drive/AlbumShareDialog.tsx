import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, LockKeyhole } from 'lucide-react';
import { useId, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { AlbumLinkDto, CreateAlbumLinkRequest } from '@archeion/shared';

import { createAlbumLink, listAlbumLinks, revokeAlbumLink } from '@/api/albumsApi';
import { describeApiError } from '@/api/describeApiError';
import { QUERY_KEYS } from '@/api/queryKeys';
import { queryStateOf } from '@/api/queryState';
import { albumRoute } from '@/app/routes';
import { useToast } from '@/components/toast/toastContext';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import Dialog from '@/components/ui/Dialog';
import InlineStatus from '@/components/ui/InlineStatus';

import LinkForm, { type LinkFormValues } from './LinkForm';
import LinkQrCode from './LinkQrCode';

type AlbumShareDialogProps = {
	readonly collection: { readonly id: string; readonly name: string };
	readonly onClose: () => void;
};

const ICON_SIZE = 16;
const TAG_ICON_SIZE = 13;

/**
 * Shares a collection as an album: a link to a page with its files, the photos as a gallery, for
 * anyone who has it until it expires. The link shows once; the working ones are listed with how
 * many times they were opened, and each can be revoked.
 */
export default function AlbumShareDialog({ collection, onClose }: AlbumShareDialogProps): ReactElement {
	const { t, i18n } = useTranslation();
	const { showToast } = useToast();
	const queryClient = useQueryClient();
	const linkFieldId = useId();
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

	async function copy(url: string): Promise<void> {
		try {
			await navigator.clipboard.writeText(url);
			showToast({ tone: 'success', message: t('shares.toasts.copied') });
		} catch {
			// Clipboard access can be refused; the link is still selectable in the field.
			showToast({ tone: 'error', message: t('shares.errors.copyFailed') });
		}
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
				{createdUrl !== null && (
					<div className="field" role="status">
						<label htmlFor={linkFieldId}>{t('shares.dialog.newLinkLabel')}</label>
						<div className="field-row">
							<input id={linkFieldId} type="text" readOnly value={createdUrl} onFocus={(event) => event.target.select()} />
							<button type="button" className="button button-secondary" onClick={() => void copy(createdUrl)}>
								<Copy size={ICON_SIZE} aria-hidden="true" />
								{t('shares.dialog.copy')}
							</button>
						</div>
						<p className="field-hint notice">{t('shares.dialog.shownOnce')}</p>
						<LinkQrCode url={createdUrl} name={collection.name} />
					</div>
				)}
				<h3>{t('shares.dialog.activeHeading')}</h3>
				{linkState.status !== 'ready' && <InlineStatus state={linkState} />}
				{linkState.status === 'ready' && linkState.data.items.length === 0 && <p className="muted">{t('albums.dialog.none')}</p>}
				{linkState.status === 'ready' && linkState.data.items.length > 0 && (
					<ul className="dialog-list">
						{linkState.data.items.map((link) => (
							<li key={link.id}>
								<span className="share-link-text">
									<span>{t('shares.dialog.expires', { date: formatExpiry(link) })}</span>
									<span className="share-link-status">
										{link.hasPassword && (
											<span className="share-link-tag">
												<LockKeyhole size={TAG_ICON_SIZE} aria-hidden="true" />
												{t('shares.dialog.withPassword')}
											</span>
										)}
										<span>{t('albums.dialog.opened', { count: link.accessCount })}</span>
									</span>
								</span>
								<button
									type="button"
									className="button button-quiet"
									aria-label={t('shares.dialog.revokeLabel', { date: formatExpiry(link) })}
									onClick={() => setRevoking(link)}
								>
									{t('shares.dialog.revoke')}
								</button>
							</li>
						))}
					</ul>
				)}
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
