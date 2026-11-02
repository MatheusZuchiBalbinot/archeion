import type { FileDto } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { getDownloadLink } from '@/features/items/data/filesApi';

// What the preview needs to show a file, wherever its link comes from: a file of the drive, which
// asks the API for a signed link, or a shared file, whose link came with the access.
export type PreviewSource = {
	// Identifies the content in the cache: a file's version, or a link's access.
	readonly cacheKey: string;
	readonly name: string;
	readonly sizeBytes: number;
	readonly signedUrl: () => Promise<ApiResult<string>>;
};

/**
 * A file of the drive as a preview source. A fresh signed link each time: one fetched for an
 * earlier preview may have expired.
 */
export function previewSourceOf(file: FileDto): PreviewSource {
	return {
		cacheKey: `${file.id}:${file.updatedAt}`,
		name: file.name,
		sizeBytes: file.sizeBytes,
		signedUrl: async () => {
			const link = await getDownloadLink(file.id);

			return link.ok ? { ok: true, data: link.data.url } : link;
		},
	};
}
