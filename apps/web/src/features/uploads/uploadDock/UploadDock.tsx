import type { TFunction } from 'i18next';
import { ChevronDown, ChevronUp, X } from 'lucide-react';
import { useId, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import IconButton from '@/components/ui/IconButton';
import { BOTTOM_LAYER_GAP_PX, BOTTOM_LAYER_SPACE, PERCENT, STATUS } from '@/constants/archeion';
import NodeIcon from '@/features/items/NodeIcon';
import { useHeightProperty } from '@/hooks/useHeightProperty';
import { localeOf } from '@/lib/format/locale';

import { isRetryable } from '../domain/uploadFailures/uploadFailures';
import { isFinished, useUploads, type ConflictChoice, type Upload } from '../uploadsContext';
import { describeUploadState } from '../uploadTexts';
import styles from './UploadDock.module.css';

type RowControlsProps = {
	readonly upload: Upload;
	readonly onCancel: (uploadId: number) => void;
	readonly onRetry: (uploadId: number) => void;
};

/**
 * Its announcements come from `UploadsProvider`.
 */
export default function UploadDock(): ReactElement | null {
	const { t, i18n } = useTranslation();
	const { uploads, clearFinished, resolveConflict, cancel, retry } = useUploads();
	const [isExpanded, setIsExpanded] = useState(true);
	const listId = useId();
	const dockRef = useHeightProperty(BOTTOM_LAYER_SPACE.uploadDock, BOTTOM_LAYER_GAP_PX);
	const locale = localeOf(i18n);

	if (uploads.length === 0) {
		return null;
	}

	const finishedCount = uploads.filter(isFinished).length;
	const isActive = finishedCount < uploads.length;
	const conflictIds = uploads.filter((upload) => upload.state.status === STATUS.conflict).map((upload) => upload.id);
	// Sending a folder again can stop on many names: one choice for all of them.
	const hasManyConflicts = conflictIds.length > 1;

	function resolveAll(choice: ConflictChoice): void {
		for (const id of conflictIds) {
			resolveConflict(id, choice);
		}
	}

	return (
		<section ref={dockRef} className={styles.uploadDock} aria-label={t('uploads.heading')}>
			<div className={styles.uploadDockHeader}>
				<h2 className={styles.uploadDockTitle}>{summarize(uploads, t)}</h2>
				<IconButton
					label={t('uploads.listToggle')}
					icon={isExpanded ? ChevronDown : ChevronUp}
					expandedControls={{ isExpanded, controls: listId }}
					onClick={() => setIsExpanded(!isExpanded)}
				/>
				{!isActive && <IconButton label={t('uploads.close')} icon={X} onClick={clearFinished} />}
			</div>
			{/* Only the words say how far it got; the bar repeats it for the eye. */}
			<div className={styles.uploadDockProgress} aria-hidden="true">
				<span style={{ width: `${(finishedCount / uploads.length) * PERCENT}%` }} />
			</div>
			{hasManyConflicts && (
				<div className={styles.uploadChoices}>
					<button type="button" className="button button-secondary" onClick={() => resolveAll('keepBoth')}>
						{t('uploads.keepBothAll', { count: conflictIds.length })}
					</button>
					<button type="button" className="button button-quiet" onClick={() => resolveAll('replace')}>
						{t('uploads.replaceAll', { count: conflictIds.length })}
					</button>
				</div>
			)}
			<ul id={listId} className={styles.uploadList} hidden={!isExpanded}>
				{uploads.map((upload) => (
					<li key={upload.id} className={styles.uploadRow}>
						<NodeIcon kind="file" name={upload.name} />
						<div className={styles.uploadBody}>
							<p className={styles.uploadName}>{upload.name}</p>
							<p className={styles.uploadDestination}>
								{t('uploads.destination', { folder: upload.destination.folderName })}
							</p>
							<div className={styles.uploadState}>
								{upload.state.status === STATUS.sending && (
									<progress
										value={upload.state.progress}
										max={1}
										aria-label={t('uploads.progressLabel', { name: upload.name })}
									/>
								)}
								<span className={upload.state.status === STATUS.failed ? 'error-text' : undefined}>
									{describeUploadState(upload.state, t, locale)}
								</span>
							</div>
							<RowControls upload={upload} onCancel={cancel} onRetry={retry} />
							{upload.state.status === STATUS.conflict && (
								<div className={styles.uploadChoices}>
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
	const failed = uploads.filter((upload) => upload.state.status === STATUS.failed).length;

	const conflicts = uploads.filter((upload) => upload.state.status === STATUS.conflict).length;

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

// Cancel until it is done; try again after a cancel, or a failure another try can fix.
function RowControls({ upload, onCancel, onRetry }: RowControlsProps): ReactElement | null {
	const { t } = useTranslation();
	const { state } = upload;
	const canCancel =
		state.status === STATUS.waiting || state.status === STATUS.sending || state.status === STATUS.checking;
	const canRetry = state.status === STATUS.canceled || (state.status === STATUS.failed && isRetryable(state.failure));

	if (canCancel) {
		return (
			<button
				type="button"
				className={styles.uploadControl}
				aria-label={t('uploads.cancelLabel', { name: upload.name })}
				onClick={() => onCancel(upload.id)}
			>
				{t('uploads.cancel')}
			</button>
		);
	}

	if (canRetry) {
		return (
			<button
				type="button"
				className={styles.uploadControl}
				aria-label={t('uploads.retryLabel', { name: upload.name })}
				onClick={() => onRetry(upload.id)}
			>
				{t('uploads.retry')}
			</button>
		);
	}

	return null;
}
