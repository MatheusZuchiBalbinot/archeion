import type { TFunction } from 'i18next';
import { ChevronDown, ChevronUp, X } from 'lucide-react';
import { useId, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import NodeIcon from '@/components/nodes/NodeIcon/NodeIcon';
import IconButton from '@/components/ui/IconButton/IconButton';
import { isRetryable } from '@/domain/errors/uploadFailures';

import { isFinished, useUploads, type Upload } from '../uploadsContext/uploadsContext';
import { describeUploadState } from '../uploadTexts/uploadTexts';
import { useDockSpace } from './useDockSpace';

const PERCENT = 100;

type RowControlsProps = {
	readonly upload: Upload;
	readonly onCancel: (uploadId: number) => void;
	readonly onRetry: (uploadId: number) => void;
};

/**
 * The uploads of this session, in a corner of every page: they keep going while the person moves
 * around, and the list folds away. Their announcements come from `UploadsProvider`.
 */
export default function UploadDock(): ReactElement | null {
	const { t, i18n } = useTranslation();
	const { uploads, clearFinished, resolveConflict, cancel, retry } = useUploads();
	const [isExpanded, setIsExpanded] = useState(true);
	const listId = useId();
	const dockRef = useDockSpace();
	const locale = i18n.resolvedLanguage ?? i18n.language;

	if (uploads.length === 0) {
		return null;
	}

	const finishedCount = uploads.filter(isFinished).length;
	const isActive = finishedCount < uploads.length;

	return (
		<section ref={dockRef} className="upload-dock" aria-label={t('uploads.heading')}>
			<div className="upload-dock-header">
				<h2 className="upload-dock-title">{summarize(uploads, t)}</h2>
				<IconButton
					label={t('uploads.listToggle')}
					icon={isExpanded ? ChevronDown : ChevronUp}
					expandedControls={{ isExpanded, controls: listId }}
					onClick={() => setIsExpanded(!isExpanded)}
				/>
				{!isActive && <IconButton label={t('uploads.close')} icon={X} onClick={clearFinished} />}
			</div>
			{/* Only the words say how far it got; the bar repeats it for the eye. */}
			<div className="upload-dock-progress" aria-hidden="true">
				<span style={{ width: `${(finishedCount / uploads.length) * PERCENT}%` }} />
			</div>
			<ul id={listId} className="upload-list" hidden={!isExpanded}>
				{uploads.map((upload) => (
					<li key={upload.id} className="upload-row">
						<NodeIcon kind="file" name={upload.name} />
						<div className="upload-body">
							<p className="upload-name">{upload.name}</p>
							<p className="upload-destination">{t('uploads.destination', { folder: upload.destination.folderName })}</p>
							<div className="upload-state">
								{upload.state.status === 'sending' && (
									<progress value={upload.state.progress} max={1} aria-label={t('uploads.progressLabel', { name: upload.name })} />
								)}
								<span className={upload.state.status === 'failed' ? 'error-text' : undefined}>{describeUploadState(upload.state, t, locale)}</span>
							</div>
							<RowControls upload={upload} onCancel={cancel} onRetry={retry} />
							{upload.state.status === 'conflict' && (
								<div className="upload-choices">
									<button
										type="button"
										className="button button-secondary"
										aria-label={t('uploads.keepBothLabel', { name: upload.name })}
										onClick={() => resolveConflict(upload.id, 'keepBoth')}
									>
										{t('uploads.keepBoth')}
									</button>
									<button
										type="button"
										className="button button-quiet"
										aria-label={t('uploads.replaceLabel', { name: upload.name })}
										onClick={() => resolveConflict(upload.id, 'replace')}
									>
										{t('uploads.replace')}
									</button>
								</div>
							)}
						</div>
					</li>
				))}
			</ul>
		</section>
	);
}

function summarize(uploads: ReadonlyArray<Upload>, t: TFunction): string {
	const active = uploads.filter((upload) => !isFinished(upload)).length;
	const failed = uploads.filter((upload) => upload.state.status === 'failed').length;

	const conflicts = uploads.filter((upload) => upload.state.status === 'conflict').length;

	if (active > 0) {
		return t('uploads.summary.active', { count: active });
	}

	if (conflicts > 0) {
		return t('uploads.summary.conflicts', { count: conflicts });
	}

	if (failed > 0) {
		return t('uploads.summary.someFailed', { done: uploads.length - failed, total: uploads.length });
	}

	return t('uploads.summary.done', { count: uploads.length });
}

// Cancel while it waits or sends; try again after a cancel, or a failure another try can fix.
function RowControls({ upload, onCancel, onRetry }: RowControlsProps): ReactElement | null {
	const { t } = useTranslation();
	const { state } = upload;
	const canCancel = state.status === 'waiting' || state.status === 'sending';
	const canRetry = state.status === 'canceled' || (state.status === 'failed' && isRetryable(state.failure));

	if (canCancel) {
		return (
			<button
				type="button"
				className="upload-control"
				aria-label={t('uploads.cancelLabel', { name: upload.name })}
				onClick={() => onCancel(upload.id)}
			>
				{t('uploads.cancel')}
			</button>
		);
	}

	if (canRetry) {
		return (
			<button type="button" className="upload-control" aria-label={t('uploads.retryLabel', { name: upload.name })} onClick={() => onRetry(upload.id)}>
				{t('uploads.retry')}
			</button>
		);
	}

	return null;
}
