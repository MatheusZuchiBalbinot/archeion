import { z } from 'zod';

import { API_PATHS, downloadLinkSchema, fillApiPath, type DownloadLink, type FileAccessKind } from '@archeion/shared';

import { getJson, requestJson, type ApiResult } from '@/api/client';

const noContentSchema = z.null();

export function getDownloadLink(fileId: string): Promise<ApiResult<DownloadLink>> {
	const path = fillApiPath(API_PATHS.fileDownload, { fileId });

	return getJson(path, downloadLinkSchema);
}

// The API cannot see the bytes leave storage, so the page tells it a file was viewed or downloaded.
export function recordFileAccess(fileId: string, kind: FileAccessKind): Promise<ApiResult<null>> {
	const path = fillApiPath(API_PATHS.fileAccess, { fileId });

	return requestJson({ method: 'POST', path, schema: noContentSchema, body: { kind } });
}
