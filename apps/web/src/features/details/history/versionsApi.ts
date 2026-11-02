import { z } from 'zod';

import {
	API_PATHS,
	downloadLinkSchema,
	fileSchema,
	fileVersionListSchema,
	fillApiPath,
	type DownloadLink,
	type FileDto,
	type FileVersionList,
} from '@archeion/shared';

import { getJson, requestJson, type ApiResult } from '@/api/client';

const noContentSchema = z.null();

export function listFileVersions(fileId: string): Promise<ApiResult<FileVersionList>> {
	return getJson(fillApiPath(API_PATHS.fileVersions, { fileId }), fileVersionListSchema);
}

export function getVersionDownloadLink(fileId: string, versionId: string): Promise<ApiResult<DownloadLink>> {
	return getJson(fillApiPath(API_PATHS.fileVersionDownload, { fileId, versionId }), downloadLinkSchema);
}

// The content the file had becomes a version in turn.
export function restoreFileVersion(fileId: string, versionId: string): Promise<ApiResult<FileDto>> {
	const path = fillApiPath(API_PATHS.fileVersionRestore, { fileId, versionId });

	return requestJson({ method: 'POST', path, schema: fileSchema });
}

export function deleteFileVersion(fileId: string, versionId: string): Promise<ApiResult<null>> {
	const path = fillApiPath(API_PATHS.fileVersion, { fileId, versionId });

	return requestJson({ method: 'DELETE', path, schema: noContentSchema });
}
