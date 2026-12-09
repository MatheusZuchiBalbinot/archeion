import { useQuery } from '@tanstack/react-query';
import { Link2Off } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';

import { shareTokenSchema, type PublicShare, type ShareDetails } from '@archeion/shared';

import { publicShareQuery, unlockPublicShare } from '@/api/links/sharesApi';
import StatusIntro from '@/components/ui/feedback/statusIntro/StatusIntro';
import { STATUS } from '@/constants/archeion';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

import LockedLink from '../LockedLink';
import SharedFile from '../sharedFile/SharedFile';
import { useLinkUnlock, type LinkUnlockState } from '../useLinkUnlock';
import { useNoReferrer } from '../useNoReferrer';
import { useShareAccess } from '../useShareAccess';

// The file, once the page may say what it is, with the password every opening asks again.
type OpenedShare = {
	readonly details: ShareDetails;
	readonly password: string | null;
};

/**
 * A link that is expired, revoked, used up, trashed or made up all look the same: unavailable. Behind a password, not
 * even the file's name shows before the right password.
 */
export default function SharedFilePage(): ReactElement {
	const { t } = useTranslation();
	const { token = '' } = useParams();
	const isWellFormed = shareTokenSchema.safeParse(token).success;
	const query = useQuery({ ...publicShareQuery(token), enabled: isWellFormed });
	const access = useShareAccess(token);
	const unlock = useLinkUnlock((password) => unlockPublicShare(token, password));
	const share = query.data?.ok === true ? query.data.data : null;
	const opened = share === null ? null : openedShareOf(share, unlock.state);
	// Used up or revoked while the page was open counts as unavailable too.
	const isGone = access.state.status === STATUS.gone || unlock.state.status === STATUS.gone;
	const isUnavailable = !isWellFormed || query.data?.ok === false || query.isError || isGone;

	useNoReferrer();
	useDocumentTitle(opened?.details.name ?? t('shares.public.title'));

	if (isUnavailable) {
		return (
			<div className="center-page">
				<StatusIntro
					tone="danger"
					icon={Link2Off}
					eyebrow={t('shares.public.unavailableEyebrow')}
					title={t('shares.public.unavailableHeading')}
					description={t('shares.public.unavailable')}
				/>
			</div>
		);
	}

	if (share === null) {
		return (
			<p role="status" className="state muted">
				{t('folders.loading')}
			</p>
		);
	}

	if (opened === null) {
		return (
			<LockedLink
				eyebrow={t('shares.public.eyebrow')}
				heading={t('shares.public.protectedHeading')}
				lead={t('shares.public.protected')}
				unlock={unlock}
			/>
		);
	}

	return (
		<div className="center-page">
			<SharedFile token={token} share={opened.details} password={opened.password} access={access} />
		</div>
	);
}

function openedShareOf(share: PublicShare, unlockState: LinkUnlockState<ShareDetails>): OpenedShare | null {
	if (!share.requiresPassword) {
		return { details: share, password: null };
	}

	if (unlockState.status === STATUS.unlocked) {
		return { details: unlockState.details, password: unlockState.password };
	}

	return null;
}
