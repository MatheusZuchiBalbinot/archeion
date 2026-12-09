import { useQuery } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { CreateUploadLinkRequest, FolderDto, UploadLinkDto } from '@archeion/shared';

import { createUploadLink, revokeUploadLink, uploadLinksQuery } from '@/api/links/uploadLinksApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { queryStateOf } from '@/api/queryState';
import { uploadLinkRoute } from '@/constants/archeion';
import { displayNameOf } from '@/features/items/folders';

import type { LinkFormValues, LinkLimitChoice } from './linkForm/LinkForm';
import LinkDialog from './LinkDialog';
import type { LinkLifecycleOptions } from './useLinkLifecycle';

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
	const { t } = useTranslation();
	const links = useQuery(uploadLinksQuery(folder.id));
	const folderName = displayNameOf(folder, t);
	const lifecycle: LinkLifecycleOptions<UploadLinkDto, CreateUploadLinkRequest> = {
		create: (request) => createUploadLink(folder.id, request),
		revoke: revokeUploadLink,
		invalidates: [QUERY_KEYS.uploadLinks(folder.id), QUERY_KEYS.activeLinks],
		routeOf: uploadLinkRoute,
		limitReachedText: t('uploadLinks.errors.limitReached'),
	};
	const limits: ReadonlyArray<LinkLimitChoice> = FILE_LIMITS.map(([key, value]) => ({
		key,
		label: t(`uploadLinks.limit.${key}`),
		value,
	}));

	function requestOf(values: LinkFormValues): CreateUploadLinkRequest {
		return { expiresInSeconds: values.expiresInSeconds, password: values.password, maxFiles: values.limit };
	}

	return (
		<LinkDialog
			title={t('uploadLinks.dialog.title', { name: folderName })}
			lead={t('uploadLinks.dialog.lead')}
			itemName={folderName}
			links={queryStateOf(links)}
			lifecycle={lifecycle}
			limitLabel={t('uploadLinks.dialog.limitLabel')}
			limits={limits}
			requestOf={requestOf}
			emptyText={t('uploadLinks.dialog.none')}
			usageOf={(link) => t('uploadLinks.dialog.received', { count: link.filesReceived, limit: link.maxFiles })}
			revokeTextOf={(expiry) => t('uploadLinks.revokeText', { name: folderName, date: expiry })}
			onClose={onClose}
		/>
	);
}
