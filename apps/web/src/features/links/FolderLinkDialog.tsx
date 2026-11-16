import { useQuery } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { CreateFolderLinkRequest, FolderDto, FolderLinkDto } from '@archeion/shared';

import { createFolderLink, folderLinksQuery, revokeFolderLink } from '@/api/links/folderLinksApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { queryStateOf } from '@/api/queryState';
import ConfirmDialog from '@/components/ui/overlays/confirmDialog/ConfirmDialog';
import Dialog from '@/components/ui/overlays/dialog/Dialog';
import { folderLinkRoute } from '@/constants/archeion';
import { useLinkLifecycle, type LinkLifecycleOptions } from '@/features/links/useLinkLifecycle';
import { dateTimeFormat, localeOf } from '@/lib/locale';
import dialogsStyles from '@/styles/modules/dialogs.module.css';

import ActiveLinkList from './activeLinkList/ActiveLinkList';
import CreatedLink from './createdLink/CreatedLink';
import LinkForm, { type LinkFormValues } from './linkForm/LinkForm';

type FolderLinkDialogProps = {
	readonly folder: FolderDto;
	readonly onClose: () => void;
};

export default function FolderLinkDialog({ folder, onClose }: FolderLinkDialogProps): ReactElement {
	const { t, i18n } = useTranslation();
	const links = useQuery(folderLinksQuery(folder.id));
	const lifecycleOptions: LinkLifecycleOptions<FolderLinkDto, CreateFolderLinkRequest> = {
		create: (request) => createFolderLink(folder.id, request),
		revoke: revokeFolderLink,
		invalidates: [QUERY_KEYS.folderLinks(folder.id), QUERY_KEYS.activeLinks],
		routeOf: folderLinkRoute,
		limitReachedText: t('folderLinks.errors.limitReached'),
	};
	const lifecycle = useLinkLifecycle(lifecycleOptions);
	const linkState = queryStateOf(links);
	const dateFormat = dateTimeFormat(localeOf(i18n), { dateStyle: 'short', timeStyle: 'short' });

	async function create(values: LinkFormValues): Promise<void> {
		const request: CreateFolderLinkRequest = { expiresInSeconds: values.expiresInSeconds, password: values.password };

		await lifecycle.create(request);
	}

	function formatExpiry(link: FolderLinkDto): string {
		return dateFormat.format(new Date(link.expiresAt));
	}

	return (
		<>
			<Dialog title={t('folderLinks.dialog.title', { name: folder.name })} onClose={onClose}>
				<p className={dialogsStyles.dialogLead}>{t('folderLinks.dialog.lead')}</p>
				<LinkForm limitLabel="" limits={[]} onCreate={create} />
				{lifecycle.createdUrl !== null && <CreatedLink url={lifecycle.createdUrl} name={folder.name} />}
				<ActiveLinkList
					state={linkState}
					emptyText={t('folderLinks.dialog.none')}
					expiryOf={formatExpiry}
					usageOf={(link) => t('folderLinks.dialog.opened', { count: link.accessCount })}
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
					<p>{t('folderLinks.revokeText', { name: folder.name, date: formatExpiry(lifecycle.revoking) })}</p>
				</ConfirmDialog>
			)}
		</>
	);
}
