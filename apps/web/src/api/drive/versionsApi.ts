import { z } from 'zod';

import {
	API_PATHS,
	downloadLinkSchema,
	fileSchema,
	fileVersionListSchema,
	fillPath,
	versionTextsSchema,
	type DownloadLink,
	type FileDto,
	type FileVersionId,
	type FileVersionList,
	type NodeId,
	type VersionTexts,
} from '@archeion/shared';

import { apiQuery, type ApiQuery } from '@/api/apiQuery';
import { getJson, requestJson, type ApiResult } from '@/api/client';
import { QUERY_KEYS } from '@/api/queryKeys';

export function fileVersionsQuery(fileId: NodeId): ApiQuery<FileVersionList> {
	return apiQuery(QUERY_KEYS.versions(fileId), () => listFileVersions(fileId));
}

const noContentSchema = z.null();

export function listFileVersions(fileId: NodeId): Promise<ApiResult<FileVersionList>> {
	return getJson(fillPath(API_PATHS.fileVersions, { fileId }), fileVersionListSchema);
}

export function getVersionDownloadLink(fileId: NodeId, versionId: FileVersionId): Promise<ApiResult<DownloadLink>> {
	return getJson(fillPath(API_PATHS.fileVersionDownload, { fileId, versionId }), downloadLinkSchema);
}

// What the indexer read of the version and of the current content, for a Word or PDF comparison.
export function versionTextsQuery(fileId: NodeId, versionId: FileVersionId): ApiQuery<VersionTexts> {
	return apiQuery(QUERY_KEYS.versionTexts(fileId, versionId), () => getVersionTexts(fileId, versionId));
}

export function getVersionTexts(fileId: NodeId, versionId: FileVersionId): Promise<ApiResult<VersionTexts>> {
	return getJson(fillPath(API_PATHS.fileVersionTexts, { fileId, versionId }), versionTextsSchema);
}

// The content the file had becomes a version in turn.
export function restoreFileVersion(fileId: NodeId, versionId: FileVersionId): Promise<ApiResult<FileDto>> {
	const path = fillPath(API_PATHS.fileVersionRestore, { fileId, versionId });

	return requestJson({ method: 'POST', path, schema: fileSchema });
}

export function deleteFileVersion(fileId: NodeId, versionId: FileVersionId): Promise<ApiResult<null>> {
	const path = fillPath(API_PATHS.fileVersion, { fileId, versionId });

	return requestJson({ method: 'DELETE', path, schema: noContentSchema });
}
