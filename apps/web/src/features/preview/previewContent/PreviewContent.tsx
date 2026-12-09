import { FileQuestion } from 'lucide-react';
import type { ComponentType, ReactElement, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { fileExtensionOf } from '@archeion/shared';

import Spinner from '@/components/ui/feedback/Spinner';
import { FILE_PREVIEW, ICON_SIZE, STATUS } from '@/constants/archeion';
import NodeIcon from '@/features/items/NodeIcon';
import { assertUnreachable } from '@/lib/assertUnreachable';
import { cx } from '@/lib/cx';
import { formatBytes } from '@/lib/formatBytes';
import { localeOf } from '@/lib/locale';
import previewStyles from '@/styles/modules/preview.module.css';

import { parseCsv } from '../domain/csv/csv';
import { previewKindOf } from '../domain/previewKind/previewKind';
import { textLinesOf } from '../domain/textLines/textLines';
import PreviewProblem from '../previewProblem/PreviewProblem';
import type { PreviewSource } from '../previewSource';
import CsvView from '../readers/csvView/CsvView';
import MarkdownView from '../readers/markdownView/MarkdownView';
import PdfReader from '../readers/pdfReader/PdfReader';
import SpreadsheetView from '../readers/spreadsheetView/SpreadsheetView';
import TextView from '../readers/textView/TextView';
import { usePdfDocument } from '../readers/usePdfDocument/usePdfDocument';
import ZoomableImage from '../readers/zoomableImage/ZoomableImage';
import { TEXT_PREVIEW_MAX_BYTES, useFileBytes, useFileText, useFileUrl, type FileContent } from '../useFileContent';
import styles from './PreviewContent.module.css';
import { useDocxRender } from './useDocxRender';
import { useSpreadsheet } from './useSpreadsheet';

type PreviewProps = {
	readonly source: PreviewSource;
	readonly onDownload: () => void;
};

type ContentStateProps = PreviewProps & {
	readonly content: Exclude<FileContent<unknown>, { status: 'ready' }>;
	readonly maxBytes: number;
};

type ReaderProps = {
	readonly bytes: Uint8Array;
	readonly name: string;
	readonly onDownload: () => void;
};

type BytesPreviewProps = PreviewProps & {
	readonly maxBytes: number;
	readonly Reader: ComponentType<ReaderProps>;
};

type TextualPreviewProps = PreviewProps & {
	readonly render: (text: string) => ReactNode;
};

// What the preview reads at most: past this a page would hold the whole file in memory to show it.
const PDF_PREVIEW_MAX_BYTES = 30_000_000;
const DOCX_PREVIEW_MAX_BYTES = 20_000_000;
const SPREADSHEET_PREVIEW_MAX_BYTES = 20_000_000;
// A look at a table, not the whole sheet.
const CSV_PREVIEW_ROWS = 300;
// A look at the text, not the whole of a long log: past this, the download has the rest.
const TEXT_PREVIEW_LINES = 5000;
const PROBLEM_ICON = <FileQuestion size={ICON_SIZE.jumbo} />;
// Popups only, for the document's links; no scripts, forms nor same origin.
const DOCUMENT_FRAME_SANDBOX = 'allow-popups allow-popups-to-escape-sandbox';

export default function PreviewContent({ source, onDownload }: PreviewProps): ReactElement {
	const kind = previewKindOf(source.name);

	switch (kind) {
		case FILE_PREVIEW.image:
			return <ImagePreview source={source} onDownload={onDownload} />;
		case FILE_PREVIEW.video:
			return <VideoPreview source={source} onDownload={onDownload} />;
		case FILE_PREVIEW.pdf:
			return (
				<BytesPreview
					source={source}
					onDownload={onDownload}
					maxBytes={PDF_PREVIEW_MAX_BYTES}
					Reader={PdfDocumentPreview}
				/>
			);
		case FILE_PREVIEW.docx:
			return (
				<BytesPreview
					source={source}
					onDownload={onDownload}
					maxBytes={DOCX_PREVIEW_MAX_BYTES}
					Reader={DocxDocumentPreview}
				/>
			);
		case FILE_PREVIEW.spreadsheet:
			return (
				<BytesPreview
					source={source}
					onDownload={onDownload}
					maxBytes={SPREADSHEET_PREVIEW_MAX_BYTES}
					Reader={WorkbookPreview}
				/>
			);
		case FILE_PREVIEW.text:
			return <TextualPreview source={source} onDownload={onDownload} render={renderText} />;
		case FILE_PREVIEW.markdown:
			return <TextualPreview source={source} onDownload={onDownload} render={renderMarkdown} />;
		case FILE_PREVIEW.csv:
			return <TextualPreview source={source} onDownload={onDownload} render={(text) => renderCsv(text, source.name)} />;
		case FILE_PREVIEW.none:
			return <NoPreview source={source} onDownload={onDownload} />;
		default:
			return assertUnreachable(kind);
	}
}

function ImagePreview({ source, onDownload }: PreviewProps): ReactElement {
	const url = useFileUrl(source);

	if (url.status !== STATUS.ready) {
		return <ContentState source={source} onDownload={onDownload} content={url} maxBytes={Infinity} />;
	}

	return (
		<div data-preview-stage className={previewStyles.previewStage}>
			<ZoomableImage src={url.content} alt={source.name} />
		</div>
	);
}

// Played from its signed link by the browser's own player, keyboard and captions included: the page
// never holds the file. No autoplay, and so no sound nobody asked for.
function VideoPreview({ source, onDownload }: PreviewProps): ReactElement {
	const { t } = useTranslation();
	const url = useFileUrl(source);

	if (url.status !== STATUS.ready) {
		return <ContentState source={source} onDownload={onDownload} content={url} maxBytes={Infinity} />;
	}

	return (
		<div data-preview-stage className={previewStyles.previewStage}>
			{/* oxlint-disable-next-line jsx-a11y/media-has-caption -- a person's own video comes without a caption file, and the app has none to give it. */}
			<video
				className={styles.previewVideo}
				src={url.content}
				controls
				preload="metadata"
				aria-label={t('preview.videoLabel', { name: source.name })}
			/>
		</div>
	);
}

// A file read whole into the page (PDF, Word, a workbook) before its reader can start.
function BytesPreview({ source, onDownload, maxBytes, Reader }: BytesPreviewProps): ReactElement {
	const content = useFileBytes(source, maxBytes);

	if (content.status !== STATUS.ready) {
		return <ContentState source={source} onDownload={onDownload} content={content} maxBytes={maxBytes} />;
	}

	// Keyed by the file: the next file in the dialog is read from scratch.
	return <Reader key={source.cacheKey} bytes={content.content} name={source.name} onDownload={onDownload} />;
}

function TextualPreview({ source, onDownload, render }: TextualPreviewProps): ReactElement {
	const content = useFileText(source, TEXT_PREVIEW_MAX_BYTES);

	if (content.status !== STATUS.ready) {
		return <ContentState source={source} onDownload={onDownload} content={content} maxBytes={TEXT_PREVIEW_MAX_BYTES} />;
	}

	return (
		<div data-preview-stage className={cx(previewStyles.previewStage, previewStyles.previewStageDocument)}>
			{render(content.content)}
		</div>
	);
}

function renderText(text: string): ReactNode {
	return <TextView text={textLinesOf(text, TEXT_PREVIEW_LINES)} />;
}

function renderMarkdown(text: string): ReactNode {
	return <MarkdownView text={text} />;
}

function renderCsv(text: string, name: string): ReactNode {
	return <CsvView table={parseCsv(text, CSV_PREVIEW_ROWS)} caption={name} />;
}

function PdfDocumentPreview({ bytes, onDownload }: ReaderProps): ReactElement {
	const { t } = useTranslation();
	const pdf = usePdfDocument(bytes);

	if (pdf.status === STATUS.loading) {
		return <PreviewLoading />;
	}

	if (pdf.status === STATUS.damaged) {
		return <PreviewProblem icon={PROBLEM_ICON} message={t('preview.damaged')} onDownload={onDownload} />;
	}

	if (pdf.status === STATUS.unavailable) {
		return <PreviewProblem icon={PROBLEM_ICON} message={t('preview.readerUnavailable')} onDownload={onDownload} />;
	}

	return (
		<div data-preview-stage className={cx(previewStyles.previewStage, styles.previewStagePdf)}>
			<PdfReader document={pdf.document} module={pdf.module} />
		</div>
	);
}

function WorkbookPreview({ bytes, onDownload }: ReaderProps): ReactElement {
	const { t } = useTranslation();
	const workbook = useSpreadsheet(bytes);

	if (workbook.status === STATUS.loading) {
		return <PreviewLoading />;
	}

	if (workbook.status === STATUS.damaged) {
		return <PreviewProblem icon={PROBLEM_ICON} message={t('preview.damaged')} onDownload={onDownload} />;
	}

	if (workbook.status === STATUS.unavailable) {
		return <PreviewProblem icon={PROBLEM_ICON} message={t('preview.readerUnavailable')} onDownload={onDownload} />;
	}

	return (
		<div data-preview-stage className={cx(previewStyles.previewStage, previewStyles.previewStageDocument)}>
			<SpreadsheetView sheets={workbook.sheets} />
		</div>
	);
}

function DocxDocumentPreview({ bytes, onDownload, name }: ReaderProps): ReactElement {
	const { t } = useTranslation();
	const render = useDocxRender(bytes);

	if (render.status === STATUS.damaged) {
		return <PreviewProblem icon={PROBLEM_ICON} message={t('preview.damaged')} onDownload={onDownload} />;
	}

	if (render.status === STATUS.unavailable) {
		return <PreviewProblem icon={PROBLEM_ICON} message={t('preview.readerUnavailable')} onDownload={onDownload} />;
	}

	if (render.status === STATUS.loading) {
		return <PreviewLoading />;
	}

	// No scripts and another origin: the document's own CSS and links stay inside the frame. Its links
	// open in a new tab, which leaves the sandbox behind.
	return (
		<div data-preview-stage className={cx(previewStyles.previewStage, previewStyles.previewStageDocument)}>
			<iframe className={styles.docxFrame} title={name} sandbox={DOCUMENT_FRAME_SANDBOX} srcDoc={render.page} />
		</div>
	);
}

// Office files and archives: the browser has no reader for them, so the file's card and the download.
function NoPreview({ source, onDownload }: PreviewProps): ReactElement {
	const { t } = useTranslation();
	const extension = fileExtensionOf(source.name) ?? '';
	const icon = <NodeIcon kind="file" name={source.name} size={ICON_SIZE.jumbo} />;

	return (
		<PreviewProblem
			icon={icon}
			message={t('preview.noPreview', { extension: extension.toUpperCase() })}
			onDownload={onDownload}
		/>
	);
}

// While the content is on its way, or when it will not come: the download stays one click away.
function ContentState({ onDownload, content, maxBytes }: ContentStateProps): ReactElement {
	const { t, i18n } = useTranslation();
	const locale = localeOf(i18n);

	if (content.status === STATUS.loading) {
		return <PreviewLoading />;
	}

	const message =
		content.status === STATUS.tooLarge
			? t('preview.tooLarge', { limit: formatBytes(maxBytes, locale) })
			: t('preview.failed');

	return <PreviewProblem icon={PROBLEM_ICON} message={message} onDownload={onDownload} />;
}

function PreviewLoading(): ReactElement {
	const { t } = useTranslation();

	return (
		<div data-preview-stage className={previewStyles.previewStage} aria-busy="true">
			<p role="status" className="inline-status">
				<Spinner />
				{t('folders.loading')}
			</p>
		</div>
	);
}
