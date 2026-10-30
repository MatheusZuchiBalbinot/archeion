import { ChevronLeft, ChevronRight, Download } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { FileDto } from '@archeion/shared';

import Dialog from '@/components/ui/Dialog';
import { formatBytes } from '@/lib/formatBytes';

import PreviewContent from './PreviewContent';
import { previewSourceOf } from './previewSource';
import { useArrowKeys } from './useArrowKeys';

type FilePreviewProps = {
	// The files of the page, in its order, and the one to open on.
	readonly files: ReadonlyArray<FileDto>;
	readonly startIndex: number;
	readonly onDownload: (file: FileDto) => void;
	readonly onClose: () => void;
};

const ICON_SIZE = 18;

/**
 * A file seen without downloading it: an image, a PDF, text, Markdown or a CSV table, and the
 * details with a download button for what the browser cannot show. The arrows (or the buttons)
 * go through the page's other files; Escape closes.
 */
export default function FilePreview({ files, startIndex, onDownload, onClose }: FilePreviewProps): ReactElement | null {
	const { t, i18n } = useTranslation();
	const [index, setIndex] = useState(startIndex);
	const file = files[index];
	const hasPrevious = index > 0;
	const hasNext = index < files.length - 1;
	const locale = i18n.resolvedLanguage ?? i18n.language;

	useArrowKeys(
		() => setIndex(Math.max(0, index - 1)),
		() => setIndex(Math.min(files.length - 1, index + 1)),
	);

	if (file === undefined) {
		return null;
	}

	return (
		<Dialog title={file.name} size="wide" onClose={onClose}>
			<p className="preview-meta">{formatBytes(file.sizeBytes, locale)}</p>
			{/* Keyed by the file: going to the next one starts its content fresh. */}
			<PreviewContent key={file.id} source={previewSourceOf(file)} onDownload={() => onDownload(file)} />
			<div className="viewer-bar">
				<button type="button" className="button button-secondary" disabled={!hasPrevious} onClick={() => setIndex(index - 1)}>
					<ChevronLeft size={ICON_SIZE} aria-hidden="true" />
					{t('viewer.previous')}
				</button>
				<p className="viewer-position">{t('viewer.position', { current: index + 1, total: files.length })}</p>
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
