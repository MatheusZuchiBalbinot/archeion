import { queryOptions, useQuery } from '@tanstack/react-query';
import { useMemo, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { FileDto, FileVersionDto, FileVersionId, NodeId } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { readFromStorage } from '@/api/drive/storageApi';
import { getVersionDownloadLink } from '@/api/drive/versionsApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import Dialog from '@/components/ui/overlays/dialog/Dialog';
import { DIFF_LINE, STATUS } from '@/constants/archeion';
import { previewSourceOf } from '@/features/preview/previewSource';
import { TEXT_PREVIEW_MAX_BYTES, useFileText } from '@/features/preview/useFileContent';
import { cx } from '@/lib/cx';
import previewStyles from '@/styles/modules/preview.module.css';

import DiffView from '../diffView/DiffView';
import { diffLines, foldUnchanged, type DiffLine } from '../textDiff/textDiff';
import styles from './VersionDiffDialog.module.css';

type VersionDiffDialogProps = {
	readonly file: FileDto;
	readonly version: FileVersionDto;
	readonly versionDate: string;
	readonly onClose: () => void;
};

type DiffSummaryProps = {
	readonly lines: ReadonlyArray<DiffLine>;
	readonly title: string;
};

// Unchanged lines kept around each change, as most diffs show them.
const CONTEXT_LINES = 3;

export default function VersionDiffDialog({ file, version, versionDate, onClose }: VersionDiffDialogProps): ReactElement {
	const { t } = useTranslation();
	const current = useFileText(previewSourceOf(file), TEXT_PREVIEW_MAX_BYTES);
	const isVersionTooLarge = version.sizeBytes > TEXT_PREVIEW_MAX_BYTES;
	const earlier = useQuery({ ...versionTextQuery(file.id, version.id), enabled: !isVersionTooLarge });
	const before = earlier.data?.ok === true ? earlier.data.data : null;
	const after = current.status === STATUS.ready ? current.content : null;
	const diff = useMemo(() => (before === null || after === null ? null : diffLines(before, after)), [before, after]);
	const title = t('diff.title', { name: file.name });
	const hasFailed = isVersionTooLarge || current.status === STATUS.failed || current.status === STATUS.tooLarge || earlier.data?.ok === false;

	return (
		<Dialog title={title} size="wide" onClose={onClose}>
			<p className={previewStyles.previewMeta}>{t('diff.subtitle', { date: versionDate })}</p>
			<div className={previewStyles.previewToolbar} />
			<div data-preview-stage className={cx(previewStyles.previewStage, previewStyles.previewStageDocument)}>
				{hasFailed && <p className={previewStyles.previewNote}>{t('diff.failed')}</p>}
				{!hasFailed && diff === null && (
					<p role="status" className={previewStyles.previewNote}>
						{t('folders.loading')}
					</p>
				)}
				{diff?.status === STATUS.tooDifferent && <p className={previewStyles.previewNote}>{t('diff.tooDifferent')}</p>}
				{diff?.status === STATUS.ready && <DiffSummary lines={diff.lines} title={title} />}
			</div>
		</Dialog>
	);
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

// A version never changes, so its text is read once.
function versionTextQuery(fileId: NodeId, versionId: FileVersionId) {
	return queryOptions({
		queryKey: QUERY_KEYS.fileContent(`${fileId}:version:${versionId}`, 'text'),
		queryFn: () => readVersionText(fileId, versionId),
		staleTime: Infinity,
	});
}

async function readVersionText(fileId: NodeId, versionId: FileVersionId): Promise<ApiResult<string>> {
	const link = await getVersionDownloadLink(fileId, versionId);

	if (!link.ok) {
		return link;
	}

	const blob = await readFromStorage(link.data.url);

	return blob.ok ? { ok: true, data: await blob.data.text() } : blob;
}
