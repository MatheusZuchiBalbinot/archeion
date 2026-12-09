import { Download, Eye, FileDown } from 'lucide-react';
import { useState, type FormEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { DownloadLink, ShareDetails } from '@archeion/shared';

import BusyButton from '@/components/ui/BusyButton';
import StatusIntro from '@/components/ui/feedback/statusIntro/StatusIntro';
import { FILE_PREVIEW, ICON_SIZE, SHARED_FILE_ACTION, STATUS } from '@/constants/archeion';
import { previewKindOf } from '@/features/preview/domain/previewKind/previewKind';
import PreviewContent from '@/features/preview/previewContent/PreviewContent';
import type { PreviewSource } from '@/features/preview/previewSource';
import { formatBytes } from '@/lib/format/formatBytes';
import { localeOf } from '@/lib/format/locale';
import { navigateTo } from '@/lib/navigation';

import type { ShareAccess } from '../useShareAccess';
import styles from './SharedFile.module.css';

type SharedFileProps = {
	readonly token: string;
	readonly share: ShareDetails;
	// The password the page was unlocked with, sent again with each opening; null when there is none.
	readonly password: string | null;
	readonly access: ShareAccess;
};

export default function SharedFile({ token, share, password, access }: SharedFileProps): ReactElement {
	const { t, i18n } = useTranslation();
	const locale = localeOf(i18n);
	const [isPreviewing, setIsPreviewing] = useState(false);
	const [hasDownloadFailed, setHasDownloadFailed] = useState(false);
	// Which button asked for access, so only that one turns while it is granted.
	const [requested, setRequested] = useState<'preview' | 'download'>('preview');
	const canPreview = previewKindOf(share.name) !== FILE_PREVIEW.none;
	// The password changed after the page was unlocked: the opening fails like any other.
	const hasAccessFailed = access.state.status === STATUS.failed || access.state.status === STATUS.wrongPassword;
	const isOpening = access.state.status === STATUS.opening;
	const isOpeningPreview = isOpening && requested === SHARED_FILE_ACTION.preview;
	const isOpeningDownload = isOpening && requested === SHARED_FILE_ACTION.download;

	async function grantedUrl(): Promise<string | null> {
		const link = await access.open(password);

		return link?.url ?? null;
	}

	async function handlePreview(event: FormEvent<HTMLFormElement>): Promise<void> {
		event.preventDefault();
		setRequested('preview');

		const url = await grantedUrl();

		setIsPreviewing(url !== null);
	}

	async function handleDownload(): Promise<void> {
		setRequested('download');

		const url = await grantedUrl();

		setHasDownloadFailed(url !== null && !navigateTo(url));
	}

	const footer = (
		<form className={styles.sharedActions} onSubmit={(event) => void handlePreview(event)}>
			{canPreview && (
				<BusyButton type="submit" className="button button-large" disabled={isOpening} isBusy={isOpeningPreview}>
					{!isOpeningPreview && <Eye size={ICON_SIZE.md} aria-hidden="true" />}
					{t('shares.public.open')}
				</BusyButton>
			)}
			<BusyButton
				className={canPreview ? 'button button-large button-secondary' : 'button button-large'}
				disabled={isOpening}
				isBusy={isOpeningDownload}
				onClick={() => void handleDownload()}
			>
				{!isOpeningDownload && <Download size={ICON_SIZE.md} aria-hidden="true" />}
				{t('shares.public.download')}
			</BusyButton>
			{(hasDownloadFailed || hasAccessFailed) && (
				<p role="alert" className="error-text">
					{t('shares.public.accessFailed')}
				</p>
			)}
		</form>
	);

	return (
		<div className={styles.sharedFile}>
			<StatusIntro
				tone="info"
				icon={FileDown}
				eyebrow={t('shares.public.eyebrow')}
				title={share.name}
				description={
					<>
						<span className="mono">{formatBytes(share.sizeBytes, locale)}</span>
						{password !== null && <span className={styles.sharedProtected}> · {t('shares.public.protected')}</span>}
					</>
				}
				footer={footer}
			/>
			{isPreviewing && access.state.status === STATUS.granted && (
				<section className={styles.sharedPreview} aria-label={share.name}>
					<PreviewContent
						source={sharedSourceOf(token, share, access.state.grant)}
						onDownload={() => void handleDownload()}
					/>
				</section>
			)}
		</div>
	);
}

// The granted link read in place; keyed by its expiry, so a new grant reads the file afresh.
function sharedSourceOf(token: string, share: ShareDetails, grant: DownloadLink): PreviewSource {
	return {
		cacheKey: `share:${token}:${grant.expiresAt}`,
		name: share.name,
		sizeBytes: share.sizeBytes,
		signedUrl: () => Promise.resolve({ ok: true, data: grant.url }),
	};
}
