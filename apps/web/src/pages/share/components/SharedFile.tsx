import { Download, Eye, FileDown, LockKeyhole } from 'lucide-react';
import { useId, useRef, useState, type ChangeEvent, type FormEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { PublicShare } from '@archeion/shared';

import PreviewContent from '@/components/preview/PreviewContent';
import type { PreviewSource } from '@/components/preview/previewSource';
import BusyButton from '@/components/ui/BusyButton';
import StatusIntro from '@/components/ui/StatusIntro';
import { previewKindOf } from '@/domain/preview/previewKind';
import { formatBytes } from '@/lib/formatBytes';
import { navigateTo } from '@/lib/navigation';

import type { ShareAccess } from '../hooks/useShareAccess';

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
// oxlint-disable-next-line complexity -- Over the limit before the limit came in: split it the next time it changes.
export default function SharedFile({ token, share, access }: SharedFileProps): ReactElement {
	const { t, i18n } = useTranslation();
	const locale = i18n.resolvedLanguage ?? i18n.language;
	const passwordId = useId();
	const passwordErrorId = useId();
	const passwordRef = useRef<HTMLInputElement>(null);
	const [password, setPassword] = useState('');
	const [isPreviewing, setIsPreviewing] = useState(false);
	const [hasDownloadFailed, setHasDownloadFailed] = useState(false);
	// Which button asked for access, so only that one turns while it is granted.
	const [requested, setRequested] = useState<'preview' | 'download'>('preview');
	const canPreview = previewKindOf(share.name) !== 'none';
	const isWrongPassword = access.state.status === 'wrongPassword';
	const isOpening = access.state.status === 'opening';
	const grant = access.state.status === 'granted' ? access.state.grant : null;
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

	function handlePasswordChange(event: ChangeEvent<HTMLInputElement>): void {
		setPassword(event.target.value);
	}

	const footer = (
		<form className="shared-actions" onSubmit={(event) => void handlePreview(event)}>
			{share.requiresPassword && (
				<div className="field shared-password">
					<label htmlFor={passwordId}>
						<LockKeyhole size={ACTION_ICON_SIZE} aria-hidden="true" />
						{t('shares.public.passwordLabel')}
					</label>
					<input
						ref={passwordRef}
						id={passwordId}
						type="password"
						autoComplete="current-password"
						required
						value={password}
						aria-invalid={isWrongPassword}
						aria-describedby={isWrongPassword ? passwordErrorId : undefined}
						onChange={handlePasswordChange}
					/>
					{isWrongPassword && (
						<p id={passwordErrorId} className="error-text">
							{t('shares.public.passwordWrong')}
						</p>
					)}
				</div>
			)}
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
	const source: PreviewSource | null =
		grant === null
			? null
			: {
					cacheKey: `share:${token}:${grant.expiresAt}`,
					name: share.name,
					sizeBytes: share.sizeBytes,
					signedUrl: () => Promise.resolve({ ok: true, data: grant.url }),
				};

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
			{isPreviewing && source !== null && (
				<section className="shared-preview" aria-label={share.name}>
					<PreviewContent source={source} onDownload={() => void handleDownload()} />
				</section>
			)}
		</div>
	);
}
