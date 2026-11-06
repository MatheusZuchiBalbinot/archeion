import { useQuery } from '@tanstack/react-query';

import type { FileDto } from '@archeion/shared';

import { imageLinkQuery } from '@/api/drive/filesApi';

/**
 * Where to load an image file from: the same short-lived link a download uses (an <img> ignores
 * its "attachment").
 */
export function useImageUrl(file: FileDto, isEnabled: boolean): string | null {
	const link = useQuery({ ...imageLinkQuery(file), enabled: isEnabled });

	return link.data?.ok === true ? link.data.data.url : null;
}
