import { API_PATHS, downloadLinkSchema, fillApiPath, type DownloadLink } from '@archeion/shared';

import { getJson, type ApiResult } from './client';

export function getDownloadLink(fileId: string): Promise<ApiResult<DownloadLink>> {
	const path = fillApiPath(API_PATHS.fileDownload, { fileId });

	return getJson(path, downloadLinkSchema);
}
