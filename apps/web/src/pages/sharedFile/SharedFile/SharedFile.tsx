import { Download, Eye, FileDown } from 'lucide-react';
import { useRef, useState, type FormEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { DownloadLink, PublicShare } from '@archeion/shared';

import PreviewContent from '@/components/preview/PreviewContent/PreviewContent';
import type { PreviewSource } from '@/components/preview/previewSource/previewSource';
import BusyButton from '@/components/ui/BusyButton/BusyButton';
import StatusIntro from '@/components/ui/StatusIntro/StatusIntro';
import { previewKindOf } from '@/domain/preview/previewKind';
import { formatBytes } from '@/lib/formatBytes';
import { navigateTo } from '@/lib/navigation';

import SharePasswordField from '../SharePasswordField/SharePasswordField';
import type { ShareAccess } from '../useShareAccess/useShareAccess';

type SharedFileProps = {
	readonly token: string;
	readonly share: PublicShare;
	readonly access: ShareAccess;
};

const ACTION_ICON_SIZE = 16;

/**
 * A shared file as its recipient sees it: what it is, the password when the link asks for one, and
 * the file itself (previewed on the page when the browser can show it) or its download.
 */
export default function SharedFile({ token, share, access }: SharedFileProps): ReactElement {
	const { t, i18n } = useTranslation();
	const locale = i18n.resolvedLanguage ?? i18n.language;
	const passwordRef = useRef<HTMLInputElement>(null);
	const [password, setPassword] = useState('');
	const [isPreviewing, setIsPreviewing] = useState(false);
	const [hasDownloadFailed, setHasDownloadFailed] = useState(false);
	// Which button asked for access, so only that one turns while it is granted.
	const [requested, setRequested] = useState<'preview' | 'download'>('preview');
	const canPreview = previewKindOf(share.name) !== 'none';
	const isWrongPassword = access.state.status === 'wrongPassword';
	const isOpening = access.state.status === 'opening';
	const isOpeningPreview = isOpening && requested === 'preview';
	const isOpeningDownload = isOpening && requested === 'download';

	async function grantOrFocus(): Promise<string | null> {
		const link = await access.open(share.requiresPassword ? password : null);

		if (link === null) {
			// A wrong password: back to its field, where the error now reads.
			passwordRef.current?.focus();

			return null;
		}

		return link.url;
	}

	async function handlePreview(event: FormEvent<HTMLFormElement>): Promise<void> {
		event.preventDefault();
		setRequested('preview');

		const url = await grantOrFocus();

		setIsPreviewing(url !== null);
	}

	async function handleDownload(): Promise<void> {
		setRequested('download');

		const url = await grantOrFocus();

		setHasDownloadFailed(url !== null && !navigateTo(url));
	}

	const footer = (
		<form className="shared-actions" onSubmit={(event) => void handlePreview(event)}>
			{share.requiresPassword && <SharePasswordField ref={passwordRef} value={password} isWrong={isWrongPassword} onChange={setPassword} />}
			{canPreview && (
				<BusyButton type="submit" className="button button-large" disabled={isOpening} isBusy={isOpeningPreview}>
					{!isOpeningPreview && <Eye size={ACTION_ICON_SIZE} aria-hidden="true" />}
					{t('shares.public.open')}
				</BusyButton>
			)}
			<BusyButton
				className={canPreview ? 'button button-large button-secondary' : 'button button-large'}
				disabled={isOpening}
				isBusy={isOpeningDownload}
				onClick={() => void handleDownload()}
			>
				{!isOpeningDownload && <Download size={ACTION_ICON_SIZE} aria-hidden="true" />}
				{t('shares.public.download')}
			</BusyButton>
			{(hasDownloadFailed || access.state.status === 'failed') && (
				<p role="alert" className="error-text">
					{t('shares.public.accessFailed')}
				</p>
			)}
		</form>
	);

	return (
		<div className="shared-file">
			<StatusIntro
				tone="info"
				icon={FileDown}
				eyebrow={t('shares.public.eyebrow')}
				title={share.name}
				description={
					<>
						<span className="mono">{formatBytes(share.sizeBytes, locale)}</span>
						{share.requiresPassword && <span className="shared-protected"> · {t('shares.public.protected')}</span>}
					</>
				}
				footer={footer}
			/>
			{isPreviewing && access.state.status === 'granted' && (
				<section className="shared-preview" aria-label={share.name}>
					<PreviewContent source={sharedSourceOf(token, share, access.state.grant)} onDownload={() => void handleDownload()} />
				</section>
			)}
		</div>
	);
}

// The granted link read in place; keyed by its expiry, so a new grant reads the file afresh.
function sharedSourceOf(token: string, share: PublicShare, grant: DownloadLink): PreviewSource {
	return {
		cacheKey: `share:${token}:${grant.expiresAt}`,
		name: share.name,
		sizeBytes: share.sizeBytes,
		signedUrl: () => Promise.resolve({ ok: true, data: grant.url }),
	};
}
