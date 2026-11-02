import { useQuery } from '@tanstack/react-query';
import { Images, Link2Off } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';

import { shareTokenSchema, type AlbumAccess } from '@archeion/shared';

import { getPublicAlbum, openPublicAlbum } from '@/api/albumsApi';
import type { ApiResult } from '@/api/client';
import { QUERY_KEYS } from '@/api/queryKeys';
import StatusIntro from '@/components/ui/StatusIntro';
import { renewalDelay } from '@/domain/albumRenewal';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useNoReferrer } from '@/hooks/useNoReferrer';

import AlbumGallery from './components/AlbumGallery';
import AlbumPasswordForm from './components/AlbumPasswordForm';

// Asked once a password is given (or right away when none is asked). Each try counts, so a second
// password after a wrong one is a new request.
type Opening = { status: 'waiting' } | { status: 'open'; password: string | null; attempt: number };

/**
 * An album as whoever received its link sees it: its photos as a gallery and its other files to
 * download, after its password when the link asks for one. Opening it is counted once per visit.
 * A link that expired, was revoked or never existed reads the same: unavailable.
 */
// oxlint-disable-next-line complexity -- Over the limit before the limit came in: split it the next time it changes.
export default function AlbumPage(): ReactElement {
	const { t } = useTranslation();
	const { token = '' } = useParams();
	const isWellFormed = shareTokenSchema.safeParse(token).success;
	const [opening, setOpening] = useState<Opening>({ status: 'waiting' });
	const described = useQuery({ queryKey: QUERY_KEYS.publicAlbum(token), queryFn: () => getPublicAlbum(token), enabled: isWellFormed });
	const album = described.data?.ok === true ? described.data.data : null;
	const password = opening.status === 'open' ? opening.password : null;
	const attempt = opening.status === 'open' ? opening.attempt : 0;
	const isOpenRequested = album !== null && (!album.requiresPassword || opening.status === 'open');
	// Opened once a visit, then asked again only before its signed links run out: the API counts that
	// as the same opening.
	const openKey = QUERY_KEYS.publicAlbumOpening(token, attempt);
	const openQuery = {
		queryKey: openKey,
		queryFn: () => openPublicAlbum(token, password),
		enabled: isOpenRequested,
		staleTime: Infinity,
		refetchInterval: renewalDelayOf,
		refetchIntervalInBackground: true,
	};
	const opened = useQuery(openQuery);
	const openResult = opened.data;
	const isWrongPassword = openResult?.ok === false && openResult.error === 'share_password_invalid';
	const isUnavailable = !isWellFormed || described.data?.ok === false || (openResult?.ok === false && !isWrongPassword);

	useNoReferrer();
	useDocumentTitle(album?.name ?? t('albums.public.title'));

	if (isUnavailable) {
		return (
			<div className="center-page">
				<StatusIntro
					tone="danger"
					icon={Link2Off}
					eyebrow={t('albums.public.eyebrow')}
					title={t('shares.public.unavailableHeading')}
					description={t('albums.public.unavailable')}
				/>
			</div>
		);
	}

	if (openResult?.ok === true) {
		return <AlbumGallery album={openResult.data} />;
	}

	if (album?.requiresPassword === true && !opened.isFetching) {
		return (
			<div className="center-page">
				<StatusIntro
					tone="info"
					icon={Images}
					eyebrow={t('albums.public.eyebrow')}
					title={album.name}
					description={t('albums.public.passwordLead')}
					footer={
						<AlbumPasswordForm
							isWrong={isWrongPassword}
							onSubmit={(given) => setOpening({ status: 'open', password: given, attempt: attempt + 1 })}
						/>
					}
				/>
			</div>
		);
	}

	return (
		<p role="status" className="state muted">
			{t('folders.loading')}
		</p>
	);
}

function renewalDelayOf(query: { readonly state: { readonly data?: ApiResult<AlbumAccess> } }): number | false {
	const result = query.state.data;

	if (result?.ok !== true) {
		return false;
	}

	return renewalDelay(new Date(result.data.expiresAt), new Date());
}
