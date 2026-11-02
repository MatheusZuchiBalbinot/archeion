import { useQuery } from '@tanstack/react-query';

import type { FileDto } from '@archeion/shared';

import { QUERY_KEYS } from '@/api/queryKeys';

import { getDownloadLink } from '../data/filesApi';

// The signed link lasts five minutes; a loaded image stays on screen past that.
const LINK_STALE_MS = 4 * 60 * 1000;

/**
 * Where to load an image file from: the same short-lived link a download uses (an <img> ignores
 * its "attachment"). Shared by the thumbnails and the viewer, so opening an image reuses the link
 * its card already has.
 */
export function useImageUrl(file: FileDto, isEnabled: boolean): string | null {
	const link = useQuery({
		queryKey: QUERY_KEYS.thumbnail(file.id, file.updatedAt),
		queryFn: () => getDownloadLink(file.id),
		enabled: isEnabled,
		staleTime: LINK_STALE_MS,
		refetchOnWindowFocus: false,
	});

	return link.data?.ok === true ? link.data.data.url : null;
}
