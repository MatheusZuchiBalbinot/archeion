import { useId, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import NodeIcon from '@/components/files/NodeIcon';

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
		<section aria-labelledby={headingId} className="card">
			<div className="card-header">
				<h2 id={headingId} className="card-title">
					{t('uploads.heading')}
				</h2>
				{hasFinished && (
					<button type="button" className="button button-quiet" onClick={clearFinished}>
						{t('uploads.clearFinished')}
					</button>
				)}
			</div>
			<ul className="upload-list">
				{uploads.map((upload) => (
					<li key={upload.id} className="upload-row">
						<NodeIcon kind="file" name={upload.name} />
						<div className="upload-body">
							<p className="upload-title">
								<span className="upload-name">{upload.name}</span>
								{upload.destination.folderId !== currentFolderId && (
									<span className="upload-destination">{t('uploads.destination', { folder: upload.destination.folderName })}</span>
								)}
							</p>
							<div className="upload-state">
								{upload.state.status === 'sending' && (
									<progress value={upload.state.progress} max={1} aria-label={t('uploads.progressLabel', { name: upload.name })} />
								)}
								<span className={upload.state.status === 'failed' ? 'error-text' : undefined}>{describeUploadState(upload.state, t, locale)}</span>
							</div>
						</div>
					</li>
				))}
			</ul>
		</section>
	);
}
