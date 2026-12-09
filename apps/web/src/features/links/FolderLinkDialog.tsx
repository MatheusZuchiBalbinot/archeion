import { useQuery } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { CreateFolderLinkRequest, FolderDto, FolderLinkDto } from '@archeion/shared';

import { createFolderLink, folderLinksQuery, revokeFolderLink } from '@/api/links/folderLinksApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { queryStateOf } from '@/api/queryState';
import { folderLinkRoute } from '@/constants/archeion';

import type { LinkFormValues } from './linkForm/LinkForm';
import LinkDialog from './LinkDialog';
import type { LinkLifecycleOptions } from './useLinkLifecycle';

type FolderLinkDialogProps = {
	readonly folder: FolderDto;
	readonly onClose: () => void;
};

export default function FolderLinkDialog({ folder, onClose }: FolderLinkDialogProps): ReactElement {
	const { t } = useTranslation();
	const links = useQuery(folderLinksQuery(folder.id));
	const lifecycle: LinkLifecycleOptions<FolderLinkDto, CreateFolderLinkRequest> = {
		create: (request) => createFolderLink(folder.id, request),
		revoke: revokeFolderLink,
		invalidates: [QUERY_KEYS.folderLinks(folder.id), QUERY_KEYS.activeLinks],
		routeOf: folderLinkRoute,
		limitReachedText: t('folderLinks.errors.limitReached'),
	};

	function requestOf(values: LinkFormValues): CreateFolderLinkRequest {
		return { expiresInSeconds: values.expiresInSeconds, password: values.password };
	}

	return (
		<LinkDialog
			title={t('folderLinks.dialog.title', { name: folder.name })}
			lead={t('folderLinks.dialog.lead')}
			itemName={folder.name}
			links={queryStateOf(links)}
			lifecycle={lifecycle}
			limitLabel=""
			limits={[]}
			requestOf={requestOf}
			emptyText={t('folderLinks.dialog.none')}
			usageOf={(link) => t('folderLinks.dialog.opened', { count: link.accessCount })}
			revokeTextOf={(expiry) => t('folderLinks.revokeText', { name: folder.name, date: expiry })}
			onClose={onClose}
		/>
	);
}
