import { useQuery } from '@tanstack/react-query';
import { Download, Link2Off } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';

import { shareTokenSchema } from '@archeion/shared';

import { QUERY_KEYS } from '@/api/queryKeys';
import { getPublicShare } from '@/api/sharesApi';
import NodeIcon from '@/components/files/NodeIcon';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { formatBytes } from '@/lib/formatBytes';
import { navigateTo } from '@/lib/navigation';

import { useNoReferrer } from './hooks/useNoReferrer';

const HERO_ICON_SIZE = 24;
const ACTION_ICON_SIZE = 16;

/**
 * What someone who received a link sees: the file, and a button to download it. A link that is
 * expired, revoked, trashed or made up all look the same: unavailable.
 */
export default function SharePage(): ReactElement {
	const { t, i18n } = useTranslation();
	const { token = '' } = useParams();
	const isWellFormed = shareTokenSchema.safeParse(token).success;
	const query = useQuery({ queryKey: QUERY_KEYS.publicShare(token), queryFn: () => getPublicShare(token), enabled: isWellFormed });
	const [hasDownloadFailed, setHasDownloadFailed] = useState(false);
	const share = query.data?.ok === true ? query.data.data : null;
	const isUnavailable = !isWellFormed || query.data?.ok === false;
	const locale = i18n.resolvedLanguage ?? i18n.language;

	useNoReferrer();
	useDocumentTitle(share?.name ?? t('shares.public.title'));

	// A fresh link each time: the one that came with the page lasts only a few minutes.
	async function download(): Promise<void> {
		const fresh = await getPublicShare(token);

		setHasDownloadFailed(!(fresh.ok && navigateTo(fresh.data.download.url)));
	}

	if (isUnavailable) {
		return (
			<div className="center-page">
				<div className="hero-card">
					<span className="hero-icon" data-tone="danger" aria-hidden="true">
						<Link2Off size={HERO_ICON_SIZE} />
					</span>
					<h1 tabIndex={-1}>{t('shares.public.unavailableHeading')}</h1>
					<p className="muted">{t('shares.public.unavailable')}</p>
				</div>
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
			<div className="hero-card">
				<NodeIcon kind="file" name={share.name} size={HERO_ICON_SIZE} />
				<p className="eyebrow">{t('shares.public.eyebrow')}</p>
				<h1 tabIndex={-1}>{share.name}</h1>
				<p className="muted mono">{formatBytes(share.sizeBytes, locale)}</p>
				<button type="button" className="button button-large" onClick={() => void download()}>
					<Download size={ACTION_ICON_SIZE} aria-hidden="true" />
					{t('shares.public.download')}
				</button>
				{hasDownloadFailed && (
					<p role="alert" className="error-text">
						{t('shares.public.downloadFailed')}
					</p>
				)}
			</div>
		</div>
	);
}
