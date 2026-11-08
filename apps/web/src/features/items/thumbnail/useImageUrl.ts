import { useQuery } from '@tanstack/react-query';

import type { DownloadLink, FileDto } from '@archeion/shared';

import { imageLinkQuery, signedImageLinkQuery } from '@/api/drive/filesApi';

/**
 * Where to load an image file from: the same short-lived link a download uses (an <img> ignores
 * its "attachment"), or the one its listing already signed.
 */
export function useImageUrl(file: FileDto, isEnabled: boolean, signed: DownloadLink | null): string | null {
	const options = signed === null ? imageLinkQuery(file) : signedImageLinkQuery(file, signed);
	const link = useQuery({ ...options, enabled: isEnabled });

	return link.data?.ok === true ? link.data.data.url : null;
}
