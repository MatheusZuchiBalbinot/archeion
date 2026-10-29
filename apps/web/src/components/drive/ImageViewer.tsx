import { ChevronLeft, ChevronRight, Download } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { FileDto } from '@archeion/shared';

import Dialog from '@/components/ui/Dialog';
import { useImageUrl } from '@/hooks/useImageUrl';

type ImageViewerProps = {
	// The images of the page, in its order, and the one to open on.
	readonly images: ReadonlyArray<FileDto>;
	readonly startIndex: number;
	readonly onDownload: (file: FileDto) => void;
	readonly onClose: () => void;
};

const ICON_SIZE = 18;

/**
 * An image on the whole screen, with the page's other images a key away: the arrows (or the
 * buttons) go to the previous and the next one, Escape closes.
 */
export default function ImageViewer({ images, startIndex, onDownload, onClose }: ImageViewerProps): ReactElement | null {
	const { t } = useTranslation();
	const [index, setIndex] = useState(startIndex);
	const file = images[index];
	const hasPrevious = index > 0;
	const hasNext = index < images.length - 1;

	useArrowKeys(
		() => setIndex(Math.max(0, index - 1)),
		() => setIndex(Math.min(images.length - 1, index + 1)),
	);

	if (file === undefined) {
		return null;
	}

	return (
		<Dialog title={file.name} size="wide" onClose={onClose}>
			<ViewerImage file={file} />
			<div className="viewer-bar">
				<button type="button" className="button button-secondary" disabled={!hasPrevious} onClick={() => setIndex(index - 1)}>
					<ChevronLeft size={ICON_SIZE} aria-hidden="true" />
					{t('viewer.previous')}
				</button>
				<p className="viewer-position">{t('viewer.position', { current: index + 1, total: images.length })}</p>
				<button type="button" className="button button-secondary" disabled={!hasNext} onClick={() => setIndex(index + 1)}>
					{t('viewer.next')}
					<ChevronRight size={ICON_SIZE} aria-hidden="true" />
				</button>
				<span className="viewer-spacer" />
				<button type="button" className="button button-secondary" onClick={() => onDownload(file)}>
					<Download size={ICON_SIZE} aria-hidden="true" />
					{t('folders.download')}
				</button>
				<button type="button" className="button" onClick={onClose}>
					{t('viewer.close')}
				</button>
			</div>
		</Dialog>
	);
}

// The left and right arrows, anywhere in the viewer (it is modal: nothing else gets the keys).
function useArrowKeys(onPrevious: () => void, onNext: () => void): void {
	const handlersRef = useRef({ onPrevious, onNext });

	useLayoutEffect(() => {
		handlersRef.current = { onPrevious, onNext };
	}, [onPrevious, onNext]);

	useEffect(() => {
		function handleKeyDown(event: KeyboardEvent): void {
			if (event.key === 'ArrowLeft') {
				handlersRef.current.onPrevious();
			}

			if (event.key === 'ArrowRight') {
				handlersRef.current.onNext();
			}
		}

		document.addEventListener('keydown', handleKeyDown);

		return () => document.removeEventListener('keydown', handleKeyDown);
	}, []);
}

// The image itself; a component of its own so its link is asked for once the file is known.
function ViewerImage({ file }: { readonly file: FileDto }): ReactElement {
	const { t } = useTranslation();
	const url = useImageUrl(file, true);

	return <div className="viewer-stage">{url === null ? <p className="muted">{t('folders.loading')}</p> : <img src={url} alt={file.name} />}</div>;
}
