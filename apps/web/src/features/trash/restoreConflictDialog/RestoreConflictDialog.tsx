import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { RestoreConflict, RestoreResolution } from '@archeion/shared';

import Dialog from '@/components/ui/overlays/dialog/Dialog';
import { displayNameOf } from '@/features/items/folders';

import type { Resolutions } from '../useRestore';
import styles from './RestoreConflictDialog.module.css';

type RestoreConflictDialogProps = {
	readonly conflicts: ReadonlyArray<RestoreConflict>;
	readonly onResolved: (resolutions: Resolutions) => void;
	readonly onCancel: () => void;
};

export default function RestoreConflictDialog({
	conflicts,
	onResolved,
	onCancel,
}: RestoreConflictDialogProps): ReactElement {
	const { t } = useTranslation();
	const [index, setIndex] = useState(0);
	const [answers, setAnswers] = useState<Resolutions>(new Map());
	const [isApplyingToAll, setIsApplyingToAll] = useState(false);
	const conflict = conflicts[index] ?? conflicts[0];
	const remaining = conflicts.length - index;
	const destinationName = conflict === undefined ? t('folders.rootName') : displayNameOf(conflict.destination, t);

	function choose(resolution: RestoreResolution): void {
		const answered = isApplyingToAll ? conflicts.slice(index) : conflicts.slice(index, index + 1);
		const nextAnswers = new Map([...answers, ...answered.map((item) => [item.batchId, resolution] as const)]);
		const nextIndex = index + answered.length;

		if (nextIndex >= conflicts.length) {
			onResolved(nextAnswers);

			return;
		}

		setAnswers(nextAnswers);
		setIndex(nextIndex);
	}

	return (
		<Dialog title={t('trash.conflict.title')} onClose={onCancel}>
			{conflicts.length > 1 && (
				<p className="muted">{t('trash.conflict.progress', { current: index + 1, total: conflicts.length })}</p>
			)}
			<p>
				{t(`trash.conflict.message.${conflict?.existing.kind ?? 'file'}`, {
					name: conflict?.name ?? '',
					folder: destinationName,
				})}
			</p>
			<ul className={styles.conflictOptions}>
				<li>{t('trash.conflict.renameHint')}</li>
				<li>{t('trash.conflict.overwriteHint')}</li>
			</ul>
			{remaining > 1 && (
				// A toggle, as asked: pressed, the next answer settles every conflict left.
				<button
					type="button"
					className="button button-secondary"
					aria-pressed={isApplyingToAll}
					onClick={() => setIsApplyingToAll(!isApplyingToAll)}
				>
					{t('trash.conflict.applyToAll', { count: remaining })}
				</button>
			)}
			<div className="dialog-actions">
				<button type="button" className="button button-secondary" onClick={onCancel}>
					{t('trash.conflict.cancel')}
				</button>
				{/* Not the main action: it sends what is already there to the trash. */}
				<button type="button" className="button button-secondary" onClick={() => choose('overwrite')}>
					{t('trash.conflict.overwrite')}
				</button>
				<button type="button" className="button" onClick={() => choose('rename')}>
					{t('trash.conflict.rename')}
				</button>
			</div>
		</Dialog>
	);
}
