import { useQuery } from '@tanstack/react-query';
import { Inbox, Link2Off } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';

import { shareTokenSchema, type PublicUploadLink, type UploadLinkDetails } from '@archeion/shared';

import { publicUploadLinkQuery, unlockUploadLink } from '@/api/links/uploadLinksApi';
import StatusIntro from '@/components/ui/feedback/statusIntro/StatusIntro';
import { STATUS } from '@/constants/archeion';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { cx } from '@/lib/cx';
import { dateTimeFormat, localeOf } from '@/lib/format/locale';

import LinkUploader from '../linkUploader/LinkUploader';
import LockedLink from '../LockedLink';
import { useLinkUnlock, type LinkUnlockState } from '../useLinkUnlock';
import { useNoReferrer } from '../useNoReferrer';
import styles from './UploadLinkPage.module.css';

// Where the files go, once the page may say it, with the password every file carries.
type OpenedLink = {
	readonly details: UploadLinkDetails;
	readonly password: string | null;
};

/**
 * Nothing of the owner's drive shows. A link that is expired, revoked, full, trashed or made up all look the same:
 * unavailable. Behind a password, not even the folder's name shows before the right one.
 */
export default function UploadLinkPage(): ReactElement {
	const { t, i18n } = useTranslation();
	const { token = '' } = useParams();
	const isWellFormed = shareTokenSchema.safeParse(token).success;
	const query = useQuery({ ...publicUploadLinkQuery(token), enabled: isWellFormed });
	const unlock = useLinkUnlock((password) => unlockUploadLink(token, password));
	const link = query.data?.ok === true ? query.data.data : null;
	const opened = link === null ? null : openedLinkOf(link, unlock.state);
	const isUnavailable =
		!isWellFormed || query.data?.ok === false || query.isError || unlock.state.status === STATUS.gone;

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

	if (opened === null) {
		return (
			<LockedLink
				eyebrow={t('uploadLinks.public.eyebrow')}
				heading={t('uploadLinks.public.protectedHeading')}
				lead={t('uploadLinks.public.protectedLead')}
				unlock={unlock}
			/>
		);
	}

	const { details } = opened;
	const until = dateTimeFormat(localeOf(i18n), { dateStyle: 'long', timeStyle: 'short' }).format(
		new Date(details.expiresAt),
	);

	return (
		<div className={cx('center-page', styles.linkUploadPage)}>
			<StatusIntro
				tone="info"
				icon={Inbox}
				eyebrow={t('uploadLinks.public.eyebrow')}
				title={t('uploadLinks.public.heading', { name: details.folderName })}
				description={t('uploadLinks.public.description')}
				footer={<p>{t('uploadLinks.public.until', { date: until })}</p>}
			/>
			<LinkUploader token={token} link={details} unlockedWith={opened.password} />
		</div>
	);
}

function openedLinkOf(link: PublicUploadLink, unlockState: LinkUnlockState<UploadLinkDetails>): OpenedLink | null {
	if (!link.requiresPassword) {
		return { details: link, password: null };
	}

	if (unlockState.status === STATUS.unlocked) {
		return { details: unlockState.details, password: unlockState.password };
	}

	return null;
}
