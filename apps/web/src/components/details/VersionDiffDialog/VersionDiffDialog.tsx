import { useQuery } from '@tanstack/react-query';
import { useMemo, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { FileDto, FileVersionDto } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { QUERY_KEYS } from '@/api/queryKeys';
import { readFromStorage } from '@/api/storageApi';
import { getVersionDownloadLink } from '@/api/versionsApi';
import { previewSourceOf } from '@/components/preview/previewSource/previewSource';
import { TEXT_PREVIEW_MAX_BYTES, useFileText } from '@/components/preview/useFileContent/useFileContent';
import Dialog from '@/components/ui/Dialog/Dialog';
import { diffLines, foldUnchanged, type DiffLine } from '@/domain/preview/textDiff';

import DiffView from '../DiffView/DiffView';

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

/**
 * What changed between an earlier version of a text file and its current content, line by line.
 */
export default function VersionDiffDialog({ file, version, versionDate, onClose }: VersionDiffDialogProps): ReactElement {
	const { t } = useTranslation();
	const current = useFileText(previewSourceOf(file), TEXT_PREVIEW_MAX_BYTES);
	const isVersionTooLarge = version.sizeBytes > TEXT_PREVIEW_MAX_BYTES;
	const earlier = useQuery({
		queryKey: QUERY_KEYS.fileContent(`${file.id}:version:${version.id}`, 'text'),
		queryFn: () => readVersionText(file.id, version.id),
		enabled: !isVersionTooLarge,
		staleTime: Infinity,
	});
	const before = earlier.data?.ok === true ? earlier.data.data : null;
	const after = current.status === 'ready' ? current.content : null;
	const diff = useMemo(() => (before === null || after === null ? null : diffLines(before, after)), [before, after]);
	const title = t('diff.title', { name: file.name });
	const hasFailed = isVersionTooLarge || current.status === 'failed' || current.status === 'tooLarge' || earlier.data?.ok === false;

	return (
		<Dialog title={title} size="wide" onClose={onClose}>
			<p className="preview-meta">{t('diff.subtitle', { date: versionDate })}</p>
			<div className="preview-toolbar" />
			<div className="preview-stage preview-stage-document">
				{hasFailed && <p className="preview-note">{t('diff.failed')}</p>}
				{!hasFailed && diff === null && (
					<p role="status" className="preview-note">
						{t('folders.loading')}
					</p>
				)}
				{diff?.status === 'tooDifferent' && <p className="preview-note">{t('diff.tooDifferent')}</p>}
				{diff?.status === 'ready' && <DiffSummary lines={diff.lines} title={title} />}
			</div>
		</Dialog>
	);
}

function DiffSummary({ lines, title }: DiffSummaryProps): ReactElement {
	const { t } = useTranslation();
	const added = lines.filter((line) => line.kind === 'added').length;
	const removed = lines.filter((line) => line.kind === 'removed').length;

	if (added === 0 && removed === 0) {
		return <p className="preview-note">{t('diff.same')}</p>;
	}

	return (
		<>
			<p className="diff-counts">
				<span data-change="added">{t('diff.addedCount', { count: added })}</span>
				<span data-change="removed">{t('diff.removedCount', { count: removed })}</span>
			</p>
			<DiffView caption={title} rows={foldUnchanged(lines, CONTEXT_LINES)} />
		</>
	);
}

async function readVersionText(fileId: string, versionId: string): Promise<ApiResult<string>> {
	const link = await getVersionDownloadLink(fileId, versionId);

	if (!link.ok) {
		return link;
	}

	const blob = await readFromStorage(link.data.url);

	return blob.ok ? { ok: true, data: await blob.data.text() } : blob;
}
