import { useQuery } from '@tanstack/react-query';
import { Inbox, Link2Off } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';

import { shareTokenSchema } from '@archeion/shared';

import { QUERY_KEYS } from '@/api/queryKeys';
import { getPublicUploadLink } from '@/api/uploadLinksApi';
import StatusIntro from '@/components/ui/StatusIntro/StatusIntro';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useNoReferrer } from '@/hooks/useNoReferrer';

import LinkUploader from '../LinkUploader/LinkUploader';

/**
 * What someone who received an upload link sees: the folder's name, and a place to send files
 * into it. Nothing of the owner's drive shows. A link that is expired, revoked, full, trashed or
 * made up all look the same: unavailable.
 */
export default function UploadLinkPage(): ReactElement {
	const { t, i18n } = useTranslation();
	const { token = '' } = useParams();
	const isWellFormed = shareTokenSchema.safeParse(token).success;
	const query = useQuery({ queryKey: QUERY_KEYS.publicUploadLink(token), queryFn: () => getPublicUploadLink(token), enabled: isWellFormed });
	const link = query.data?.ok === true ? query.data.data : null;
	const isUnavailable = !isWellFormed || query.data?.ok === false;

	useNoReferrer();
	useDocumentTitle(t('uploadLinks.public.title'));

	if (isUnavailable) {
		return (
			<div className="center-page">
				<StatusIntro
					tone="danger"
					icon={Link2Off}
					eyebrow={t('shares.public.unavailableEyebrow')}
					title={t('uploadLinks.public.unavailableHeading')}
					description={t('uploadLinks.public.unavailable')}
				/>
			</div>
		);
	}

	if (link === null) {
		return (
			<p role="status" className="state muted">
				{t('folders.loading')}
			</p>
		);
	}

	const until = new Intl.DateTimeFormat(i18n.resolvedLanguage ?? i18n.language, { dateStyle: 'long', timeStyle: 'short' }).format(
		new Date(link.expiresAt),
	);

	return (
		<div className="center-page link-upload-page">
			<StatusIntro
				tone="info"
				icon={Inbox}
				eyebrow={t('uploadLinks.public.eyebrow')}
				title={t('uploadLinks.public.heading', { name: link.folderName })}
				description={t('uploadLinks.public.description')}
				footer={<p>{t('uploadLinks.public.until', { date: until })}</p>}
			/>
			<LinkUploader token={token} link={link} />
		</div>
	);
}
