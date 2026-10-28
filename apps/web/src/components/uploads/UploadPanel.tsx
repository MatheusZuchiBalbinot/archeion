import { useId, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { isFinished, useUploads } from './uploadsContext';
import { describeUploadState } from './uploadTexts';

type UploadPanelProps = {
	// The folder on screen: uploads to any other one say where they go.
	readonly currentFolderId: string;
};

/**
 * The uploads of this session, with their progress. Their announcements come from
 * `UploadsProvider`, so they are heard on any page.
 */
export default function UploadPanel({ currentFolderId }: UploadPanelProps): ReactElement | null {
	const { t, i18n } = useTranslation();
	const { uploads, clearFinished } = useUploads();
	const headingId = useId();
	const locale = i18n.resolvedLanguage ?? i18n.language;
	const hasFinished = uploads.some(isFinished);

	if (uploads.length === 0) {
		return null;
	}

	return (
		<section aria-labelledby={headingId} className="upload-panel">
			<h2 id={headingId}>{t('uploads.heading')}</h2>
			<ul className="upload-list">
				{uploads.map((upload) => (
					<li key={upload.id} className="upload-row">
						<span className="file-name">{upload.name}</span>
						{upload.destination.folderId !== currentFolderId && (
							<span className="muted">{t('uploads.destination', { folder: upload.destination.folderName })}</span>
						)}
						{upload.state.status === 'sending' && (
							<progress value={upload.state.progress} max={1} aria-label={t('uploads.progressLabel', { name: upload.name })} />
						)}
						<span className={upload.state.status === 'failed' ? 'error-text' : 'muted'}>{describeUploadState(upload.state, t, locale)}</span>
					</li>
				))}
			</ul>
			{hasFinished && (
				<button type="button" className="button button-secondary" onClick={clearFinished}>
					{t('uploads.clearFinished')}
				</button>
			)}
		</section>
	);
}
