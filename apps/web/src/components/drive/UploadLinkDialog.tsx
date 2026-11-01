import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, LockKeyhole } from 'lucide-react';
import { useId, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { CreateUploadLinkRequest, FolderDto, UploadLinkDto } from '@archeion/shared';

import { describeApiError } from '@/api/describeApiError';
import { QUERY_KEYS } from '@/api/queryKeys';
import { queryStateOf } from '@/api/queryState';
import { createUploadLink, listUploadLinks, revokeUploadLink } from '@/api/uploadLinksApi';
import { uploadLinkRoute } from '@/app/routes';
import { useToast } from '@/components/toast/toastContext';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import Dialog from '@/components/ui/Dialog';
import InlineStatus from '@/components/ui/InlineStatus';
import { isRootFolder } from '@/domain/folders';

import LinkForm, { type LinkFormValues, type LinkLimitChoice } from './LinkForm';
import LinkQrCode from './LinkQrCode';

type UploadLinkDialogProps = {
	readonly folder: FolderDto;
	readonly onClose: () => void;
};

// How many files the link takes in all; "no limit" is the most a link may take.
const FILE_LIMITS = [
	['none', null],
	['one', 1],
	['ten', 10],
	['fifty', 50],
	['hundred', 100],
] as const;
const ICON_SIZE = 16;
const TAG_ICON_SIZE = 13;

/**
 * Asks someone for files: a link to a page where they send files into this folder, without an
 * account and without seeing anything else. The link shows once; the active ones are listed with
 * how many files came in, and each can be revoked.
 */
export default function UploadLinkDialog({ folder, onClose }: UploadLinkDialogProps): ReactElement {
	const { t, i18n } = useTranslation();
	const { showToast } = useToast();
	const queryClient = useQueryClient();
	const linkFieldId = useId();
	const [createdUrl, setCreatedUrl] = useState<string | null>(null);
	const [revoking, setRevoking] = useState<UploadLinkDto | null>(null);
	const links = useQuery({ queryKey: QUERY_KEYS.uploadLinks(folder.id), queryFn: () => listUploadLinks(folder.id) });
	const linkState = queryStateOf(links);
	// The root's own name is empty: it reads as "My files", as everywhere else.
	const folderName = isRootFolder(folder) ? t('folders.rootName') : folder.name;
	const dateFormat = new Intl.DateTimeFormat(i18n.resolvedLanguage ?? i18n.language, { dateStyle: 'short', timeStyle: 'short' });
	const limits: ReadonlyArray<LinkLimitChoice> = FILE_LIMITS.map(([key, value]) => ({ key, label: t(`uploadLinks.limit.${key}`), value }));

	async function refreshLinks(): Promise<void> {
		await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.uploadLinks(folder.id) });
	}

	async function create(values: LinkFormValues): Promise<void> {
		const request: CreateUploadLinkRequest = { expiresInSeconds: values.expiresInSeconds, password: values.password, maxFiles: values.limit };
		const result = await createUploadLink(folder.id, request);

		if (!result.ok) {
			const message = result.error === 'share_link_limit_reached' ? t('uploadLinks.errors.limitReached') : describeApiError(result.error, t);

			showToast({ tone: 'error', message });

			return;
		}

		setCreatedUrl(`${window.location.origin}${uploadLinkRoute(result.data.token)}`);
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

	async function revoke(link: UploadLinkDto): Promise<void> {
		const result = await revokeUploadLink(link.id);

		setRevoking(null);
		showToast(result.ok ? { tone: 'success', message: t('shares.toasts.revoked') } : { tone: 'error', message: describeApiError(result.error, t) });
		await refreshLinks();
	}

	function formatExpiry(link: UploadLinkDto): string {
		return dateFormat.format(new Date(link.expiresAt));
	}

	return (
		<>
			<Dialog title={t('uploadLinks.dialog.title', { name: folderName })} onClose={onClose}>
				<p className="dialog-lead">{t('uploadLinks.dialog.lead')}</p>
				<LinkForm limitLabel={t('uploadLinks.dialog.limitLabel')} limits={limits} onCreate={create} />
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
						<LinkQrCode url={createdUrl} name={folderName} />
					</div>
				)}
				<h3>{t('shares.dialog.activeHeading')}</h3>
				{linkState.status !== 'ready' && <InlineStatus state={linkState} />}
				{linkState.status === 'ready' && linkState.data.items.length === 0 && <p className="muted">{t('uploadLinks.dialog.none')}</p>}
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
										<span>{t('uploadLinks.dialog.received', { count: link.filesReceived, limit: link.maxFiles })}</span>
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
					<p>{t('uploadLinks.revokeText', { name: folderName, date: formatExpiry(revoking) })}</p>
				</ConfirmDialog>
			)}
		</>
	);
}
