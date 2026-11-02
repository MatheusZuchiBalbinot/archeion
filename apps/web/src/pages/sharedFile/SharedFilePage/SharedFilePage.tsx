import { useQuery } from '@tanstack/react-query';
import { Link2Off } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';

import { shareTokenSchema } from '@archeion/shared';

import { QUERY_KEYS } from '@/api/queryKeys';
import { getPublicShare } from '@/api/sharesApi';
import StatusIntro from '@/components/ui/StatusIntro/StatusIntro';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useNoReferrer } from '@/hooks/useNoReferrer';

import SharedFile from '../SharedFile/SharedFile';
import { useShareAccess } from '../useShareAccess/useShareAccess';

/**
 * What someone who received a link sees: the file, its password when the link asks for one, and the
 * file itself or its download. A link that is expired, revoked, used up, trashed or made up all
 * look the same: unavailable.
 */
export default function SharedFilePage(): ReactElement {
	const { t } = useTranslation();
	const { token = '' } = useParams();
	const isWellFormed = shareTokenSchema.safeParse(token).success;
	const query = useQuery({ queryKey: QUERY_KEYS.publicShare(token), queryFn: () => getPublicShare(token), enabled: isWellFormed });
	const access = useShareAccess(token);
	const share = query.data?.ok === true ? query.data.data : null;
	// Used up or revoked while the page was open counts as unavailable too.
	const isUnavailable = !isWellFormed || query.data?.ok === false || access.state.status === 'gone';

	useNoReferrer();
	useDocumentTitle(share?.name ?? t('shares.public.title'));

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

	return (
		<div className="center-page">
			<SharedFile token={token} share={share} access={access} />
		</div>
	);
}
