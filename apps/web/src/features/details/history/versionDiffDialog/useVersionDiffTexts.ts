import { queryOptions, useQuery } from '@tanstack/react-query';

import type { FileDto, FileVersionDto, FileVersionId, NodeId } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { readFromStorage } from '@/api/drive/storageApi';
import { getVersionDownloadLink, versionTextsQuery } from '@/api/drive/versionsApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { STATUS } from '@/constants/archeion';
import { previewSourceOf } from '@/features/preview/previewSource';
import { TEXT_PREVIEW_MAX_BYTES, useFileText } from '@/features/preview/useFileContent';

// The two texts a comparison needs, or why it cannot have them.
export type DiffTexts =
	| { readonly status: 'loading' }
	| { readonly status: 'failed' }
	// The version was replaced before the indexer read it, so no text of it was kept.
	| { readonly status: 'earlierUnread' }
	// The indexer has not read the current content yet.
	| { readonly status: 'currentUnread' }
	| { readonly status: 'ready'; readonly before: string; readonly after: string };

const LOADING: DiffTexts = { status: 'loading' };
const FAILED: DiffTexts = { status: 'failed' };

/**
 * A text file's version and its current content, each read from storage as the preview reads it.
 */
export function useFileDiffTexts(file: FileDto, version: FileVersionDto): DiffTexts {
	const current = useFileText(previewSourceOf(file), TEXT_PREVIEW_MAX_BYTES);
	const isVersionTooLarge = version.sizeBytes > TEXT_PREVIEW_MAX_BYTES;
	const earlier = useQuery({ ...versionTextQuery(file.id, version.id), enabled: !isVersionTooLarge });
	const isCurrentUnusable = current.status === STATUS.failed || current.status === STATUS.tooLarge;
	const hasFailed = isVersionTooLarge || isCurrentUnusable || earlier.data?.ok === false;

	if (hasFailed) {
		return FAILED;
	}

	const before = earlier.data?.ok === true ? earlier.data.data : null;
	const isLoading = before === null || current.status !== STATUS.ready;

	if (isLoading) {
		return LOADING;
	}

	return { status: 'ready', before, after: current.content };
}

/**
 * A Word or PDF version and its current content, by the text the indexer read of each.
 */
export function useExtractedDiffTexts(file: FileDto, version: FileVersionDto): DiffTexts {
	const query = useQuery(versionTextsQuery(file.id, version.id));

	if (query.data === undefined) {
		return LOADING;
	}

	if (!query.data.ok) {
		return FAILED;
	}

	const { earlier, current } = query.data.data;

	if (earlier === null) {
		return { status: 'earlierUnread' };
	}

	if (current === null) {
		return { status: 'currentUnread' };
	}

	return { status: 'ready', before: earlier, after: current };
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
