import { useMemo, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { FileDto, FileVersionDto } from '@archeion/shared';

import Dialog from '@/components/ui/overlays/dialog/Dialog';
import { DIFF_LINE, DIFF_SOURCE, STATUS } from '@/constants/archeion';
import { assertUnreachable } from '@/lib/assertUnreachable';
import { cx } from '@/lib/cx';
import previewStyles from '@/styles/modules/preview.module.css';

import type { DiffSource } from '../diffSource';
import DiffView from '../diffView/DiffView';
import { diffLines, foldUnchanged, type DiffLine } from '../textDiff/textDiff';
import { useExtractedDiffTexts, useFileDiffTexts, type DiffTexts } from './useVersionDiffTexts';
import styles from './VersionDiffDialog.module.css';

type VersionDiffDialogProps = {
	readonly file: FileDto;
	readonly version: FileVersionDto;
	readonly versionDate: string;
	readonly source: DiffSource;
	readonly onClose: () => void;
};

type SourceDiffProps = {
	readonly file: FileDto;
	readonly version: FileVersionDto;
	readonly title: string;
};

type DiffOutcomeProps = {
	readonly texts: DiffTexts;
	readonly title: string;
};

type TextComparisonProps = {
	readonly before: string;
	readonly after: string;
	readonly title: string;
};

type DiffSummaryProps = {
	readonly lines: ReadonlyArray<DiffLine>;
	readonly title: string;
};

// Unchanged lines kept around each change, as most diffs show them.
const CONTEXT_LINES = 3;

export default function VersionDiffDialog({
	file,
	version,
	versionDate,
	source,
	onClose,
}: VersionDiffDialogProps): ReactElement {
	const { t } = useTranslation();
	const title = t('diff.title', { name: file.name });

	return (
		<Dialog title={title} size="wide" onClose={onClose}>
			<p className={previewStyles.previewMeta}>{t('diff.subtitle', { date: versionDate })}</p>
			<div className={previewStyles.previewToolbar} />
			<div data-preview-stage className={cx(previewStyles.previewStage, previewStyles.previewStageDocument)}>
				{source === DIFF_SOURCE.fileText ? (
					<FileTextDiff file={file} version={version} title={title} />
				) : (
					<ExtractedTextDiff file={file} version={version} title={title} />
				)}
			</div>
		</Dialog>
	);
}

function FileTextDiff({ file, version, title }: SourceDiffProps): ReactElement {
	return <DiffOutcome texts={useFileDiffTexts(file, version)} title={title} />;
}

function ExtractedTextDiff({ file, version, title }: SourceDiffProps): ReactElement {
	return <DiffOutcome texts={useExtractedDiffTexts(file, version)} title={title} />;
}

function DiffOutcome({ texts, title }: DiffOutcomeProps): ReactElement {
	const { t } = useTranslation();

	switch (texts.status) {
		case STATUS.ready:
			return <TextComparison before={texts.before} after={texts.after} title={title} />;
		case STATUS.loading:
			return (
				<p role="status" className={previewStyles.previewNote}>
					{t('folders.loading')}
				</p>
			);
		case STATUS.failed:
			return <p className={previewStyles.previewNote}>{t('diff.failed')}</p>;
		case STATUS.earlierUnread:
			return <p className={previewStyles.previewNote}>{t('diff.earlierUnread')}</p>;
		case STATUS.currentUnread:
			return <p className={previewStyles.previewNote}>{t('diff.currentUnread')}</p>;
		default:
			return assertUnreachable(texts);
	}
}

function TextComparison({ before, after, title }: TextComparisonProps): ReactElement {
	const { t } = useTranslation();
	const diff = useMemo(() => diffLines(before, after), [before, after]);

	if (diff.status === STATUS.tooDifferent) {
		return <p className={previewStyles.previewNote}>{t('diff.tooDifferent')}</p>;
	}

	return <DiffSummary lines={diff.lines} title={title} />;
}

function DiffSummary({ lines, title }: DiffSummaryProps): ReactElement {
	const { t } = useTranslation();
	const added = lines.filter((line) => line.kind === DIFF_LINE.added).length;
	const removed = lines.filter((line) => line.kind === DIFF_LINE.removed).length;

	if (added === 0 && removed === 0) {
		return <p className={previewStyles.previewNote}>{t('diff.same')}</p>;
	}

	return (
		<>
			<p className={styles.diffCounts}>
				<span data-change="added">{t('diff.addedCount', { count: added })}</span>
				<span data-change="removed">{t('diff.removedCount', { count: removed })}</span>
			</p>
			<DiffView caption={title} rows={foldUnchanged(lines, CONTEXT_LINES)} />
		</>
	);
}
