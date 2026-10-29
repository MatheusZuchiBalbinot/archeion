import { useQuery } from '@tanstack/react-query';
import { useState, type ReactElement } from 'react';

import type { FileDto } from '@archeion/shared';

import { getDownloadLink } from '@/api/filesApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { fileCategoryOf } from '@/domain/fileCategory';
import { useInView } from '@/hooks/useInView';

import NodeIcon from './NodeIcon';

type ThumbnailProps = {
	readonly file: FileDto;
	readonly iconSize: number;
};

// The signed link lasts five minutes; a loaded image stays on screen past that.
const LINK_STALE_MS = 4 * 60 * 1000;

/**
 * An image file shows itself; any other file, an image that fails to load or one not near the
 * screen yet, its icon. The image is the file itself, through the same short-lived link a
 * download uses (an <img> ignores its "attachment"): there are no resized copies yet, so only what
 * scrolls near the screen is asked for. Decorative: the name next to it says what it is.
 */
export default function Thumbnail({ file, iconSize }: ThumbnailProps): ReactElement {
	const isImage = fileCategoryOf(file.name) === 'image';
	const [frameRef, isInView] = useInView<HTMLSpanElement>();
	const [hasFailed, setHasFailed] = useState(false);
	const link = useQuery({
		queryKey: QUERY_KEYS.thumbnail(file.id, file.updatedAt),
		queryFn: () => getDownloadLink(file.id),
		enabled: isImage && isInView,
		staleTime: LINK_STALE_MS,
		refetchOnWindowFocus: false,
	});
	const url = link.data?.ok === true ? link.data.data.url : null;
	const canShowImage = url !== null && !hasFailed;

	return (
		<span ref={frameRef} className="thumbnail" data-loaded={canShowImage ? '' : undefined}>
			{canShowImage ? (
				<img src={url} alt="" loading="lazy" decoding="async" onError={() => setHasFailed(true)} />
			) : (
				<NodeIcon kind="file" name={file.name} size={iconSize} />
			)}
		</span>
	);
}
