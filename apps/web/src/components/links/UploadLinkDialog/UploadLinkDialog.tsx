import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { CreateUploadLinkRequest, FolderDto, UploadLinkDto } from '@archeion/shared';

import { describeApiError } from '@/api/describeApiError';
import { QUERY_KEYS } from '@/api/queryKeys';
import { queryStateOf } from '@/api/queryState';
import { createUploadLink, listUploadLinks, revokeUploadLink } from '@/api/uploadLinksApi';
import { useToast } from '@/components/toast/toastContext/toastContext';
import ConfirmDialog from '@/components/ui/ConfirmDialog/ConfirmDialog';
import Dialog from '@/components/ui/Dialog/Dialog';
import { uploadLinkRoute } from '@/constants/routes';
import { isRootFolder } from '@/domain/folders/folders';

import ActiveLinkList from '../ActiveLinkList/ActiveLinkList';
import CreatedLink from '../CreatedLink/CreatedLink';
import LinkForm, { type LinkFormValues, type LinkLimitChoice } from '../LinkForm/LinkForm';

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

/**
 * Asks someone for files: a link to a page where they send files into this folder, without an
 * account and without seeing anything else. The link shows once; the active ones are listed with
 * how many files came in, and each can be revoked.
 */
export default function UploadLinkDialog({ folder, onClose }: UploadLinkDialogProps): ReactElement {
	const { t, i18n } = useTranslation();
	const { showToast } = useToast();
	const queryClient = useQueryClient();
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
				{createdUrl !== null && <CreatedLink url={createdUrl} name={folderName} />}
				<ActiveLinkList
					state={linkState}
					emptyText={t('uploadLinks.dialog.none')}
					expiryOf={formatExpiry}
					usageOf={(link) => t('uploadLinks.dialog.received', { count: link.filesReceived, limit: link.maxFiles })}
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
					<p>{t('uploadLinks.revokeText', { name: folderName, date: formatExpiry(revoking) })}</p>
				</ConfirmDialog>
			)}
		</>
	);
}
