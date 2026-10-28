import type { TFunction } from 'i18next';
import { useId, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { MAX_FILE_SIZE_BYTES, MAX_ITEMS_PER_USER, USER_QUOTA_BYTES } from '@archeion/shared';

import { assertUnreachable } from '@/lib/assertUnreachable';
import { formatBytes } from '@/lib/formatBytes';

import type { Upload, UploadState } from '../hooks/useFileUploads';
import type { UploadFailure } from '../uploadFailures';

type UploadPanelProps = {
	readonly uploads: ReadonlyArray<Upload>;
	readonly onClearFinished: () => void;
};

/**
 * The uploads of this folder, with their progress. The live region announces each file as it
 * finishes; it is rendered even when empty, because screen readers only announce changes.
 */
export default function UploadPanel({ uploads, onClearFinished }: UploadPanelProps): ReactElement {
	const { t, i18n } = useTranslation();
	const headingId = useId();
	const locale = i18n.resolvedLanguage ?? i18n.language;
	const lastFinished = uploads.findLast(isFinished);
	const announcement = lastFinished === undefined ? '' : announce(lastFinished, t, locale);
	const hasFinished = lastFinished !== undefined;

	return (
		<>
			<div role="status" className="visually-hidden">
				{announcement}
			</div>
			{uploads.length > 0 && (
				<section aria-labelledby={headingId} className="upload-panel">
					<h2 id={headingId}>{t('uploads.heading')}</h2>
					<ul className="upload-list">
						{uploads.map((upload) => (
							<li key={upload.id} className="upload-row">
								<span className="file-name">{upload.name}</span>
								{upload.state.status === 'sending' && (
									<progress value={upload.state.progress} max={1} aria-label={t('uploads.progressLabel', { name: upload.name })} />
								)}
								<span className={upload.state.status === 'failed' ? 'error-text' : 'muted'}>{describeState(upload.state, t, locale)}</span>
							</li>
						))}
					</ul>
					{hasFinished && (
						<button type="button" className="button button-secondary" onClick={onClearFinished}>
							{t('uploads.clearFinished')}
						</button>
					)}
				</section>
			)}
		</>
	);
}

function isFinished(upload: Upload): boolean {
	return upload.state.status === 'done' || upload.state.status === 'failed';
}

function announce(upload: Upload, t: TFunction, locale: string): string {
	if (upload.state.status === 'failed') {
		return t('uploads.announce.failed', { name: upload.name, reason: describeFailure(upload.state.failure, t, locale) });
	}

	return t('uploads.announce.done', { name: upload.name });
}

function describeState(state: UploadState, t: TFunction, locale: string): string {
	switch (state.status) {
		case 'waiting':
			return t('uploads.status.waiting');
		case 'sending':
			return t('uploads.status.sending', { progress: state.progress });
		case 'checking':
			return t('uploads.status.checking');
		case 'done':
			return t('uploads.status.done');
		case 'failed':
			return describeFailure(state.failure, t, locale);
		default:
			return assertUnreachable(state);
	}
}

function describeFailure(failure: UploadFailure, t: TFunction, locale: string): string {
	const limits = { maxSize: formatBytes(MAX_FILE_SIZE_BYTES, locale), quota: formatBytes(USER_QUOTA_BYTES, locale), limit: MAX_ITEMS_PER_USER };

	return t(`uploads.failures.${failure}`, limits);
}
