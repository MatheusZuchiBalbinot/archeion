import { useQuery } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { CreateUploadLinkRequest, FolderDto, UploadLinkDto } from '@archeion/shared';

import { createUploadLink, revokeUploadLink, uploadLinksQuery } from '@/api/links/uploadLinksApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { queryStateOf } from '@/api/queryState';
import ConfirmDialog from '@/components/ui/overlays/confirmDialog/ConfirmDialog';
import Dialog from '@/components/ui/overlays/dialog/Dialog';
import { uploadLinkRoute } from '@/constants/archeion';
import { displayNameOf } from '@/features/items/folders';
import { useLinkLifecycle, type LinkLifecycleOptions } from '@/features/links/useLinkLifecycle';
import { dateTimeFormat, localeOf } from '@/lib/locale';
import dialogsStyles from '@/styles/modules/dialogs.module.css';

import ActiveLinkList from './activeLinkList/ActiveLinkList';
import CreatedLink from './createdLink/CreatedLink';
import LinkForm, { type LinkFormValues, type LinkLimitChoice } from './linkForm/LinkForm';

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

export default function UploadLinkDialog({ folder, onClose }: UploadLinkDialogProps): ReactElement {
	const { t, i18n } = useTranslation();
	const links = useQuery(uploadLinksQuery(folder.id));
	const lifecycleOptions: LinkLifecycleOptions<UploadLinkDto, CreateUploadLinkRequest> = {
		create: (request) => createUploadLink(folder.id, request),
		revoke: revokeUploadLink,
		invalidates: [QUERY_KEYS.uploadLinks(folder.id), QUERY_KEYS.activeLinks],
		routeOf: uploadLinkRoute,
		limitReachedText: t('uploadLinks.errors.limitReached'),
	};
	const lifecycle = useLinkLifecycle(lifecycleOptions);
	const linkState = queryStateOf(links);
	const folderName = displayNameOf(folder, t);
	const dateFormat = dateTimeFormat(localeOf(i18n), { dateStyle: 'short', timeStyle: 'short' });
	const limits: ReadonlyArray<LinkLimitChoice> = FILE_LIMITS.map(([key, value]) => ({ key, label: t(`uploadLinks.limit.${key}`), value }));

	async function create(values: LinkFormValues): Promise<void> {
		const request: CreateUploadLinkRequest = { expiresInSeconds: values.expiresInSeconds, password: values.password, maxFiles: values.limit };

		await lifecycle.create(request);
	}

	function formatExpiry(link: UploadLinkDto): string {
		return dateFormat.format(new Date(link.expiresAt));
	}

	return (
		<>
			<Dialog title={t('uploadLinks.dialog.title', { name: folderName })} onClose={onClose}>
				<p className={dialogsStyles.dialogLead}>{t('uploadLinks.dialog.lead')}</p>
				<LinkForm limitLabel={t('uploadLinks.dialog.limitLabel')} limits={limits} onCreate={create} />
				{lifecycle.createdUrl !== null && <CreatedLink url={lifecycle.createdUrl} name={folderName} />}
				<ActiveLinkList
					state={linkState}
					emptyText={t('uploadLinks.dialog.none')}
					expiryOf={formatExpiry}
					usageOf={(link) => t('uploadLinks.dialog.received', { count: link.filesReceived, limit: link.maxFiles })}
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
					<p>{t('uploadLinks.revokeText', { name: folderName, date: formatExpiry(lifecycle.revoking) })}</p>
				</ConfirmDialog>
			)}
		</>
	);
}
