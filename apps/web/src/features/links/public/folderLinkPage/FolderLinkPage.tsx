import { useQuery } from '@tanstack/react-query';
import { Link2Off } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';

import { shareTokenSchema, type FolderBrowse, type PublicFolder } from '@archeion/shared';

import { browseFolderLink, publicFolderLinkQuery } from '@/api/links/folderLinksApi';
import StatusIntro from '@/components/ui/feedback/statusIntro/StatusIntro';
import { STATUS } from '@/constants/archeion';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

import FolderListing from '../folderListing/FolderListing';
import LockedLink from '../LockedLink';
import { useLinkUnlock, type LinkUnlockState } from '../useLinkUnlock';
import { useNoReferrer } from '../useNoReferrer';

// The password every request of the opened folder carries; null for a link without one.
type OpenedFolder = { readonly password: string | null };

/**
 * Nothing of the owner's drive above or beside the folder shows. A link that is expired, revoked,
 * trashed or made up looks the same: unavailable. Behind a password, not even the folder's name
 * shows before the right one.
 */
export default function FolderLinkPage(): ReactElement {
	const { t } = useTranslation();
	const { token = '' } = useParams();
	const isWellFormed = shareTokenSchema.safeParse(token).success;
	const query = useQuery({ ...publicFolderLinkQuery(token), enabled: isWellFormed });
	const unlock = useLinkUnlock((password) => browseFolderLink(token, { password, folderId: null }));
	const [isGone, setIsGone] = useState(false);
	const link = query.data?.ok === true ? query.data.data : null;
	const opened = link === null ? null : openedFolderOf(link, unlock.state);
	const isUnavailable =
		!isWellFormed || query.data?.ok === false || query.isError || unlock.state.status === STATUS.gone || isGone;

	useNoReferrer();
	useDocumentTitle(titleOf(link, t('folderLinks.public.title')));

	if (isUnavailable) {
		return (
			<div className="center-page">
				<StatusIntro
					tone="danger"
					icon={Link2Off}
					eyebrow={t('shares.public.unavailableEyebrow')}
					title={t('shares.public.unavailableHeading')}
					description={t('folderLinks.public.unavailable')}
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
				eyebrow={t('folderLinks.public.eyebrow')}
				heading={t('folderLinks.public.protectedHeading')}
				lead={t('folderLinks.public.protectedLead')}
				unlock={unlock}
			/>
		);
	}

	return <FolderListing token={token} password={opened.password} onGone={() => setIsGone(true)} />;
}

function openedFolderOf(link: PublicFolder, unlockState: LinkUnlockState<FolderBrowse>): OpenedFolder | null {
	if (!link.requiresPassword) {
		return { password: null };
	}

	if (unlockState.status === STATUS.unlocked) {
		return { password: unlockState.password };
	}

	return null;
}

// Behind a password the description leaves the name out.
function titleOf(link: PublicFolder | null, fallback: string): string {
	if (link === null || link.requiresPassword) {
		return fallback;
	}

	return link.name;
}
