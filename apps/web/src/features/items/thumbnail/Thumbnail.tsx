import { useState, type ReactElement } from 'react';
import { preconnect } from 'react-dom';

import { FILE_CATEGORY, fileCategoryOf, type DownloadLink, type FileDto } from '@archeion/shared';

import { FILES_ORIGIN } from '@/constants/archeion';

import NodeIcon from '../NodeIcon';
import { useImageUrl } from './useImageUrl';
import { useInView } from './useInView';

type ThumbnailProps = {
	readonly file: FileDto;
	readonly iconSize: number;
	// A link the listing already signed, so the grid asks the API nothing per thumbnail.
	readonly signed?: DownloadLink | null;
	// Above the fold: asked at once and first, without waiting to stay in view, since the page's
	// largest paint is likely one of these.
	readonly isPriority?: boolean;
};

/**
 * The image is the file itself, through the same short-lived link a download uses (an <img> ignores
 * its "attachment"): there are no resized copies yet, so only what scrolls near the screen is asked
 * for. Decorative: the name next to it says what it is.
 */
export default function Thumbnail({ file, iconSize, signed = null, isPriority = false }: ThumbnailProps): ReactElement {
	const isImage = fileCategoryOf(file.name) === FILE_CATEGORY.image;
	const [frameRef, isInView] = useInView<HTMLSpanElement>();
	const [hasFailed, setHasFailed] = useState(false);
	const isWanted = isPriority || isInView;
	const url = useImageUrl(file, isImage && isWanted, signed);
	const canShowImage = url !== null && !hasFailed;

	// Opened while the link is signed, and only where an image will show: on every page it went unused.
	if (isImage && isWanted) {
		preconnect(FILES_ORIGIN);
	}

	return (
		<span ref={frameRef} className="thumbnail" data-loaded={canShowImage ? '' : undefined}>
			{canShowImage ? (
				<img
					src={url}
					alt=""
					loading={isPriority ? 'eager' : 'lazy'}
					fetchPriority={isPriority ? 'high' : 'auto'}
					decoding="async"
					onError={() => setHasFailed(true)}
				/>
			) : (
				<NodeIcon kind="file" name={file.name} size={iconSize} />
			)}
		</span>
	);
}
