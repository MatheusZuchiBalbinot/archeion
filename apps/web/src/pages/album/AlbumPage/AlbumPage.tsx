import { Images, Link2Off } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';

import StatusIntro from '@/components/ui/StatusIntro/StatusIntro';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useNoReferrer } from '@/hooks/useNoReferrer';
import { assertUnreachable } from '@/lib/assertUnreachable';

import AlbumGallery from '../AlbumGallery/AlbumGallery';
import AlbumPasswordForm from '../AlbumPasswordForm/AlbumPasswordForm';
import { useAlbumOpening } from './useAlbumOpening';

/**
 * An album as whoever received its link sees it: its photos as a gallery and its other files to
 * download, after its password when the link asks for one. Opening it is counted once per visit.
 * A link that expired, was revoked or never existed reads the same: unavailable.
 */
export default function AlbumPage(): ReactElement {
	const { t } = useTranslation();
	const { token = '' } = useParams();
	const { name, state } = useAlbumOpening(token);

	useNoReferrer();
	useDocumentTitle(name ?? t('albums.public.title'));

	switch (state.status) {
		case 'unavailable':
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
		case 'open':
			return <AlbumGallery album={state.access} />;
		case 'password':
			return (
				<div className="center-page">
					<StatusIntro
						tone="info"
						icon={Images}
						eyebrow={t('albums.public.eyebrow')}
						title={state.name}
						description={t('albums.public.passwordLead')}
						footer={<AlbumPasswordForm isWrong={state.isWrong} onSubmit={state.submit} />}
					/>
				</div>
			);
		case 'loading':
			return (
				<p role="status" className="state muted">
					{t('folders.loading')}
				</p>
			);
		default:
			return assertUnreachable(state);
	}
}
