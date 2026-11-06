import { z } from 'zod';

import {
	API_PATHS,
	downloadLinkSchema,
	fillPath,
	MS_PER_SECOND,
	type DownloadLink,
	type FileAccessKind,
	type FileDto,
	type NodeId,
} from '@archeion/shared';

import { apiQuery, type ApiQuery } from '@/api/apiQuery';
import { getJson, requestJson, type ApiResult } from '@/api/client';
import { QUERY_KEYS } from '@/api/queryKeys';

const noContentSchema = z.null();

// A signed link lasts five minutes; one a minute from its end is asked again before it is used.
export const SIGNED_LINK_STALE_MS = 4 * 60 * MS_PER_SECOND;

// Shared by the thumbnails and the viewer, so opening an image reuses the link its card already has.
export function imageLinkQuery(file: FileDto): ApiQuery<DownloadLink> {
	const link = apiQuery(QUERY_KEYS.thumbnail(file.id, file.updatedAt), () => getDownloadLink(file.id));

	return { ...link, staleTime: SIGNED_LINK_STALE_MS, refetchOnWindowFocus: false };
}

export function getDownloadLink(fileId: NodeId): Promise<ApiResult<DownloadLink>> {
	const path = fillPath(API_PATHS.fileDownload, { fileId });

	return getJson(path, downloadLinkSchema);
}

// The API cannot see the bytes leave storage, so the page tells it a file was viewed or downloaded.
export function recordFileAccess(fileId: NodeId, kind: FileAccessKind): Promise<ApiResult<null>> {
	const path = fillPath(API_PATHS.fileAccess, { fileId });

	return requestJson({ method: 'POST', path, schema: noContentSchema, body: { kind } });
}
