import { useState, type ReactElement } from 'react';

import type { FileDto } from '@archeion/shared';

import { fileCategoryOf } from '@/domain/fileCategory';
import { useImageUrl } from '@/hooks/useImageUrl';
import { useInView } from '@/hooks/useInView';

import NodeIcon from './NodeIcon';

type ThumbnailProps = {
	readonly file: FileDto;
	readonly iconSize: number;
};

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
	const url = useImageUrl(file, isImage && isInView);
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
