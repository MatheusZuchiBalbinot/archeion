import { Download, FileQuestion } from 'lucide-react';
import { useEffect, useMemo, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { fileExtensionOf } from '@archeion/shared';

import NodeIcon from '@/components/drive/NodeIcon';
import { parseCsv } from '@/domain/preview/csv';
import { parseMarkdown } from '@/domain/preview/markdown';
import { previewKindOf } from '@/domain/preview/previewKind';
import { textLinesOf } from '@/domain/preview/textLines';
import { assertUnreachable } from '@/lib/assertUnreachable';
import { formatBytes } from '@/lib/formatBytes';

import CsvView from './CsvView';
import MarkdownView from './MarkdownView';
import type { PreviewSource } from './previewSource';
import TextView from './TextView';
import { TEXT_PREVIEW_MAX_BYTES, useFileBlob, useFileText, useFileUrl, type FileContent } from './useFileContent';

type PreviewProps = {
	readonly source: PreviewSource;
	readonly onDownload: () => void;
};

type ContentStateProps = PreviewProps & {
	readonly content: Exclude<FileContent<unknown>, { status: 'ready' }>;
	readonly maxBytes: number;
};

type PdfFrameProps = {
	readonly blob: Blob;
	readonly title: string;
};

// What the preview reads at most: past this a page would hold the whole file in memory to show it.
const PDF_VIEWER_OPTIONS = '#toolbar=0&navpanes=0&view=FitH';
const PDF_PREVIEW_MAX_BYTES = 30_000_000;
// A look at a table, not the whole sheet.
const CSV_PREVIEW_ROWS = 300;
// A look at the text, not the whole of a long log: past this, the download has the rest.
const TEXT_PREVIEW_LINES = 5000;
const ICON_SIZE = 18;
const NO_PREVIEW_ICON_SIZE = 40;

/**
 * The file itself, in the form its kind allows (`previewKindOf`).
 */
export default function PreviewContent({ source, onDownload }: PreviewProps): ReactElement {
	const kind = previewKindOf(source.name);

	switch (kind) {
		case 'image':
			return <ImagePreview source={source} onDownload={onDownload} />;
		case 'pdf':
			return <PdfPreview source={source} onDownload={onDownload} />;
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
		<div className="preview-stage">
			<img src={url.content} alt={source.name} />
		</div>
	);
}

function PdfPreview({ source, onDownload }: PreviewProps): ReactElement {
	const content = useFileBlob(source, PDF_PREVIEW_MAX_BYTES);

	if (content.status !== 'ready') {
		return <ContentState source={source} onDownload={onDownload} content={content} maxBytes={PDF_PREVIEW_MAX_BYTES} />;
	}

	return (
		<div className="preview-stage preview-stage-document">
			<PdfFrame blob={content.content} title={source.name} />
		</div>
	);
}

// The browser's own PDF viewer, on a short-lived address for the bytes: the signed link would make
// the browser download the file (it is sent as an attachment) instead of showing it.
function PdfFrame({ blob, title }: PdfFrameProps): ReactElement {
	const url = useMemo(() => URL.createObjectURL(new Blob([blob], { type: 'application/pdf' })), [blob]);

	useEffect(() => () => URL.revokeObjectURL(url), [url]);

	// The browser's own bar would show the blob's id as the document's name; the dialog has the real
	// name and its own download button. Chromium and Firefox both read these from the fragment.
	return <iframe className="preview-pdf" src={`${url}${PDF_VIEWER_OPTIONS}`} title={title} />;
}

function TextPreview({ source, onDownload }: PreviewProps): ReactElement {
	const content = useFileText(source, TEXT_PREVIEW_MAX_BYTES);

	if (content.status !== 'ready') {
		return <ContentState source={source} onDownload={onDownload} content={content} maxBytes={TEXT_PREVIEW_MAX_BYTES} />;
	}

	return (
		<div className="preview-stage preview-stage-document">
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
		<div className="preview-stage preview-stage-document">
			<MarkdownView blocks={parseMarkdown(content.content)} />
		</div>
	);
}

function CsvPreview({ source, onDownload }: PreviewProps): ReactElement {
	const content = useFileText(source, TEXT_PREVIEW_MAX_BYTES);

	if (content.status !== 'ready') {
		return <ContentState source={source} onDownload={onDownload} content={content} maxBytes={TEXT_PREVIEW_MAX_BYTES} />;
	}

	return (
		<div className="preview-stage preview-stage-document">
			<CsvView table={parseCsv(content.content, CSV_PREVIEW_ROWS)} caption={source.name} />
		</div>
	);
}

// Office files and archives: the browser has no reader for them, so the file's card and the download.
function NoPreview({ source, onDownload }: PreviewProps): ReactElement {
	const { t } = useTranslation();
	const extension = fileExtensionOf(source.name) ?? '';

	return (
		<div className="preview-stage">
			<div className="preview-empty">
				<NodeIcon kind="file" name={source.name} size={NO_PREVIEW_ICON_SIZE} />
				<p className="preview-empty-title">{t('preview.noPreview', { extension: extension.toUpperCase() })}</p>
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
		return (
			<div className="preview-stage" aria-busy="true">
				<p role="status" className="muted">
					{t('folders.loading')}
				</p>
			</div>
		);
	}

	const message = content.status === 'tooLarge' ? t('preview.tooLarge', { limit: formatBytes(maxBytes, locale) }) : t('preview.failed');

	return (
		<div className="preview-stage">
			<div className="preview-empty">
				<span className="preview-empty-icon" aria-hidden="true">
					<FileQuestion size={NO_PREVIEW_ICON_SIZE} />
				</span>
				<p className="preview-empty-title">{message}</p>
				<button type="button" className="button" onClick={onDownload}>
					<Download size={ICON_SIZE} aria-hidden="true" />
					{t('folders.download')}
				</button>
			</div>
		</div>
	);
}
