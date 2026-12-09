import { Images, Link2Off } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';

import StatusIntro from '@/components/ui/feedback/statusIntro/StatusIntro';
import { STATUS } from '@/constants/archeion';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { assertUnreachable } from '@/lib/assertUnreachable';

import AlbumGallery from '../albumGallery/AlbumGallery';
import LinkPasswordForm, { type LinkPasswordError } from '../linkPasswordForm/LinkPasswordForm';
import { useNoReferrer } from '../useNoReferrer';
import { useAlbumOpening } from './useAlbumOpening';

/**
 * A link that expired, was revoked or never existed reads the same: unavailable.
 */
export default function AlbumPage(): ReactElement {
	const { t } = useTranslation();
	const { token = '' } = useParams();
	const { name, state } = useAlbumOpening(token);

	useNoReferrer();
	useDocumentTitle(name ?? t('albums.public.title'));

	switch (state.status) {
		case STATUS.unavailable:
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
		case STATUS.open:
			return <AlbumGallery album={state.access} />;
		case STATUS.password:
			return (
				<div className="center-page">
					<StatusIntro
						tone="info"
						icon={Images}
						eyebrow={t('albums.public.eyebrow')}
						title={t('albums.public.protectedHeading')}
						description={t('albums.public.passwordLead')}
						footer={
							<LinkPasswordForm
								submitLabel={t('albums.public.open')}
								error={passwordErrorOf(state.isWrong)}
								isBusy={false}
								onSubmit={state.submit}
							/>
						}
					/>
				</div>
			);
		case STATUS.loading:
			return (
				<p role="status" className="state muted">
					{t('folders.loading')}
				</p>
			);
		default:
			return assertUnreachable(state);
	}
}

function passwordErrorOf(isWrong: boolean): LinkPasswordError | null {
	return isWrong ? 'wrongPassword' : null;
}
