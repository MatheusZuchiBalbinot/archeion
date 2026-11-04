import { Download, FileQuestion } from 'lucide-react';
import { useRef, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { fileExtensionOf } from '@archeion/shared';

import Spinner from '@/components/ui/feedback/Spinner';
import NodeIcon from '@/features/items/NodeIcon';
import { assertUnreachable } from '@/lib/assertUnreachable';
import { cx } from '@/lib/cx';
import { formatBytes } from '@/lib/formatBytes';
import previewStyles from '@/styles/preview.module.css';

import { parseCsv } from '../domain/csv/csv';
import { previewKindOf } from '../domain/previewKind/previewKind';
import { textLinesOf } from '../domain/textLines/textLines';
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

type BytesPreviewProps = PreviewProps & {
	readonly bytes: Uint8Array;
};

type PreviewProblemProps = {
	readonly message: string;
	readonly onDownload: () => void;
};

// What the preview reads at most: past this a page would hold the whole file in memory to show it.
const PDF_PREVIEW_MAX_BYTES = 30_000_000;
const DOCX_PREVIEW_MAX_BYTES = 20_000_000;
const SPREADSHEET_PREVIEW_MAX_BYTES = 20_000_000;
// A look at a table, not the whole sheet.
const CSV_PREVIEW_ROWS = 300;
// A look at the text, not the whole of a long log: past this, the download has the rest.
const TEXT_PREVIEW_LINES = 5000;
const ICON_SIZE = 18;
const NO_PREVIEW_ICON_SIZE = 40;

export default function PreviewContent({ source, onDownload }: PreviewProps): ReactElement {
	const kind = previewKindOf(source.name);

	switch (kind) {
		case 'image':
			return <ImagePreview source={source} onDownload={onDownload} />;
		case 'pdf':
			return <PdfPreview source={source} onDownload={onDownload} />;
		case 'docx':
			return <DocxPreview source={source} onDownload={onDownload} />;
		case 'spreadsheet':
			return <SpreadsheetPreview source={source} onDownload={onDownload} />;
		case 'text':
			return <TextPreview source={source} onDownload={onDownload} />;
		case 'markdown':
			return <MarkdownPreview source={source} onDownload={onDownload} />;
		case 'csv':
			return <CsvPreview source={source} onDownload={onDownload} />;
		case 'none':
			return <NoPreview source={source} onDownload={onDownload} />;
		default:
			return assertUnreachable(kind);
	}
}

function ImagePreview({ source, onDownload }: PreviewProps): ReactElement {
	const url = useFileUrl(source);

	if (url.status !== 'ready') {
		return <ContentState source={source} onDownload={onDownload} content={url} maxBytes={Infinity} />;
	}

	return (
		<div data-preview-stage className={previewStyles.previewStage}>
			<ZoomableImage src={url.content} alt={source.name} />
		</div>
	);
}

function PdfPreview({ source, onDownload }: PreviewProps): ReactElement {
	const content = useFileBytes(source, PDF_PREVIEW_MAX_BYTES);

	if (content.status !== 'ready') {
		return <ContentState source={source} onDownload={onDownload} content={content} maxBytes={PDF_PREVIEW_MAX_BYTES} />;
	}

	// Keyed by the file: the next file in the dialog starts loading from scratch.
	return <PdfDocumentPreview key={source.cacheKey} source={source} onDownload={onDownload} bytes={content.content} />;
}

function PdfDocumentPreview({ bytes, onDownload }: BytesPreviewProps): ReactElement {
	const { t } = useTranslation();
	const pdf = usePdfDocument(bytes);

	if (pdf.status === 'loading') {
		return <PreviewLoading />;
	}

	if (pdf.status === 'damaged') {
		return <PreviewProblem message={t('preview.damaged')} onDownload={onDownload} />;
	}

	return (
		<div data-preview-stage className={cx(previewStyles.previewStage, styles.previewStagePdf)}>
			<PdfReader document={pdf.document} module={pdf.module} />
		</div>
	);
}

function SpreadsheetPreview({ source, onDownload }: PreviewProps): ReactElement {
	const content = useFileBytes(source, SPREADSHEET_PREVIEW_MAX_BYTES);

	if (content.status !== 'ready') {
		return <ContentState source={source} onDownload={onDownload} content={content} maxBytes={SPREADSHEET_PREVIEW_MAX_BYTES} />;
	}

	// Keyed by the file: the next workbook in the dialog is read from scratch.
	return <WorkbookPreview key={source.cacheKey} source={source} onDownload={onDownload} bytes={content.content} />;
}

function WorkbookPreview({ bytes, onDownload }: BytesPreviewProps): ReactElement {
	const { t } = useTranslation();
	const workbook = useSpreadsheet(bytes);

	if (workbook.status === 'loading') {
		return <PreviewLoading />;
	}

	if (workbook.status === 'damaged') {
		return <PreviewProblem message={t('preview.damaged')} onDownload={onDownload} />;
	}

	return (
		<div data-preview-stage className={cx(previewStyles.previewStage, previewStyles.previewStageDocument)}>
			<SpreadsheetView sheets={workbook.sheets} />
		</div>
	);
}

function DocxPreview({ source, onDownload }: PreviewProps): ReactElement {
	const content = useFileBytes(source, DOCX_PREVIEW_MAX_BYTES);

	if (content.status !== 'ready') {
		return <ContentState source={source} onDownload={onDownload} content={content} maxBytes={DOCX_PREVIEW_MAX_BYTES} />;
	}

	// Keyed by the file: the next file in the dialog is drawn from scratch.
	return <DocxDocumentPreview key={source.cacheKey} source={source} onDownload={onDownload} bytes={content.content} />;
}

function DocxDocumentPreview({ bytes, onDownload }: BytesPreviewProps): ReactElement {
	const { t } = useTranslation();
	const hostRef = useRef<HTMLDivElement>(null);
	const status = useDocxRender(hostRef, bytes);

	if (status === 'damaged') {
		return <PreviewProblem message={t('preview.damaged')} onDownload={onDownload} />;
	}

	// The host stays mounted while the document is drawn into it, hidden until it is ready.
	return (
		<div data-preview-stage className={cx(previewStyles.previewStage, previewStyles.previewStageDocument)}>
			{status === 'loading' && <PreviewLoading />}
			<div ref={hostRef} className={styles.docxHost} hidden={status !== 'ready'} />
		</div>
	);
}

function TextPreview({ source, onDownload }: PreviewProps): ReactElement {
	const content = useFileText(source, TEXT_PREVIEW_MAX_BYTES);

	if (content.status !== 'ready') {
		return <ContentState source={source} onDownload={onDownload} content={content} maxBytes={TEXT_PREVIEW_MAX_BYTES} />;
	}

	return (
		<div data-preview-stage className={cx(previewStyles.previewStage, previewStyles.previewStageDocument)}>
			<TextView text={textLinesOf(content.content, TEXT_PREVIEW_LINES)} />
		</div>
	);
}

function MarkdownPreview({ source, onDownload }: PreviewProps): ReactElement {
	const content = useFileText(source, TEXT_PREVIEW_MAX_BYTES);

	if (content.status !== 'ready') {
		return <ContentState source={source} onDownload={onDownload} content={content} maxBytes={TEXT_PREVIEW_MAX_BYTES} />;
	}

	return (
		<div data-preview-stage className={cx(previewStyles.previewStage, previewStyles.previewStageDocument)}>
			<MarkdownView text={content.content} />
		</div>
	);
}

function CsvPreview({ source, onDownload }: PreviewProps): ReactElement {
	const content = useFileText(source, TEXT_PREVIEW_MAX_BYTES);

	if (content.status !== 'ready') {
		return <ContentState source={source} onDownload={onDownload} content={content} maxBytes={TEXT_PREVIEW_MAX_BYTES} />;
	}

	return (
		<div data-preview-stage className={cx(previewStyles.previewStage, previewStyles.previewStageDocument)}>
			<CsvView table={parseCsv(content.content, CSV_PREVIEW_ROWS)} caption={source.name} />
		</div>
	);
}

// Office files and archives: the browser has no reader for them, so the file's card and the download.
function NoPreview({ source, onDownload }: PreviewProps): ReactElement {
	const { t } = useTranslation();
	const extension = fileExtensionOf(source.name) ?? '';

	return (
		<div data-preview-stage className={previewStyles.previewStage}>
			<div className={styles.previewEmpty}>
				<NodeIcon kind="file" name={source.name} size={NO_PREVIEW_ICON_SIZE} />
				<p className={styles.previewEmptyTitle}>{t('preview.noPreview', { extension: extension.toUpperCase() })}</p>
				<button type="button" className="button" onClick={onDownload}>
					<Download size={ICON_SIZE} aria-hidden="true" />
					{t('folders.download')}
				</button>
			</div>
		</div>
	);
}

// While the content is on its way, or when it will not come: the download stays one click away.
function ContentState({ onDownload, content, maxBytes }: ContentStateProps): ReactElement {
	const { t, i18n } = useTranslation();
	const locale = i18n.resolvedLanguage ?? i18n.language;

	if (content.status === 'loading') {
		return <PreviewLoading />;
	}

	const message = content.status === 'tooLarge' ? t('preview.tooLarge', { limit: formatBytes(maxBytes, locale) }) : t('preview.failed');

	return <PreviewProblem message={message} onDownload={onDownload} />;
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

// What the preview cannot show, and why, with the download one click away.
function PreviewProblem({ message, onDownload }: PreviewProblemProps): ReactElement {
	const { t } = useTranslation();

	return (
		<div data-preview-stage className={previewStyles.previewStage}>
			<div className={styles.previewEmpty}>
				<span className={styles.previewEmptyIcon} aria-hidden="true">
					<FileQuestion size={NO_PREVIEW_ICON_SIZE} />
				</span>
				<p className={styles.previewEmptyTitle}>{message}</p>
				<button type="button" className="button" onClick={onDownload}>
					<Download size={ICON_SIZE} aria-hidden="true" />
					{t('folders.download')}
				</button>
			</div>
		</div>
	);
}
