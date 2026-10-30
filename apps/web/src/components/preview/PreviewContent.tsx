import { Download, FileQuestion } from 'lucide-react';
import { useEffect, useMemo, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { fileExtensionOf, type FileDto } from '@archeion/shared';

import NodeIcon from '@/components/drive/NodeIcon';
import { parseCsv } from '@/domain/preview/csv';
import { parseMarkdown } from '@/domain/preview/markdown';
import { previewKindOf } from '@/domain/preview/previewKind';
import { useImageUrl } from '@/hooks/useImageUrl';
import { assertUnreachable } from '@/lib/assertUnreachable';
import { formatBytes } from '@/lib/formatBytes';

import CsvView from './CsvView';
import MarkdownView from './MarkdownView';
import { useFileBlob, useFileText, type FileContent } from './useFileContent';

type PreviewProps = {
	readonly file: FileDto;
	readonly onDownload: (file: FileDto) => void;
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
const TEXT_PREVIEW_MAX_BYTES = 2_000_000;
const PDF_PREVIEW_MAX_BYTES = 30_000_000;
// A look at a table, not the whole sheet.
const CSV_PREVIEW_ROWS = 300;
const ICON_SIZE = 18;
const NO_PREVIEW_ICON_SIZE = 40;

/**
 * The file itself, in the form its kind allows (`previewKindOf`).
 */
export default function PreviewContent({ file, onDownload }: PreviewProps): ReactElement {
	const kind = previewKindOf(file.name);

	switch (kind) {
		case 'image':
			return <ImagePreview file={file} onDownload={onDownload} />;
		case 'pdf':
			return <PdfPreview file={file} onDownload={onDownload} />;
		case 'text':
			return <TextPreview file={file} onDownload={onDownload} />;
		case 'markdown':
			return <MarkdownPreview file={file} onDownload={onDownload} />;
		case 'csv':
			return <CsvPreview file={file} onDownload={onDownload} />;
		case 'none':
			return <NoPreview file={file} onDownload={onDownload} />;
		default:
			return assertUnreachable(kind);
	}
}

function ImagePreview({ file }: PreviewProps): ReactElement {
	const { t } = useTranslation();
	const url = useImageUrl(file, true);

	return <div className="preview-stage">{url === null ? <p className="muted">{t('folders.loading')}</p> : <img src={url} alt={file.name} />}</div>;
}

function PdfPreview({ file, onDownload }: PreviewProps): ReactElement {
	const content = useFileBlob(file, PDF_PREVIEW_MAX_BYTES);

	if (content.status !== 'ready') {
		return <ContentState file={file} onDownload={onDownload} content={content} maxBytes={PDF_PREVIEW_MAX_BYTES} />;
	}

	return (
		<div className="preview-stage preview-stage-document">
			<PdfFrame blob={content.content} title={file.name} />
		</div>
	);
}

// The browser's own PDF viewer, on a short-lived address for the bytes: the signed link would make
// the browser download the file (it is sent as an attachment) instead of showing it.
function PdfFrame({ blob, title }: PdfFrameProps): ReactElement {
	const url = useMemo(() => URL.createObjectURL(new Blob([blob], { type: 'application/pdf' })), [blob]);

	useEffect(() => () => URL.revokeObjectURL(url), [url]);

	return <iframe className="preview-pdf" src={url} title={title} />;
}

function TextPreview({ file, onDownload }: PreviewProps): ReactElement {
	const content = useFileText(file, TEXT_PREVIEW_MAX_BYTES);

	if (content.status !== 'ready') {
		return <ContentState file={file} onDownload={onDownload} content={content} maxBytes={TEXT_PREVIEW_MAX_BYTES} />;
	}

	return (
		<div className="preview-stage preview-stage-document">
			<pre className="preview-text">{content.content}</pre>
		</div>
	);
}

function MarkdownPreview({ file, onDownload }: PreviewProps): ReactElement {
	const content = useFileText(file, TEXT_PREVIEW_MAX_BYTES);

	if (content.status !== 'ready') {
		return <ContentState file={file} onDownload={onDownload} content={content} maxBytes={TEXT_PREVIEW_MAX_BYTES} />;
	}

	return (
		<div className="preview-stage preview-stage-document">
			<MarkdownView blocks={parseMarkdown(content.content)} />
		</div>
	);
}

function CsvPreview({ file, onDownload }: PreviewProps): ReactElement {
	const content = useFileText(file, TEXT_PREVIEW_MAX_BYTES);

	if (content.status !== 'ready') {
		return <ContentState file={file} onDownload={onDownload} content={content} maxBytes={TEXT_PREVIEW_MAX_BYTES} />;
	}

	return (
		<div className="preview-stage preview-stage-document">
			<CsvView table={parseCsv(content.content, CSV_PREVIEW_ROWS)} caption={file.name} />
		</div>
	);
}

// Office files and archives: the browser has no reader for them, so the file's card and the download.
function NoPreview({ file, onDownload }: PreviewProps): ReactElement {
	const { t } = useTranslation();
	const extension = fileExtensionOf(file.name) ?? '';

	return (
		<div className="preview-stage">
			<div className="preview-empty">
				<NodeIcon kind="file" name={file.name} size={NO_PREVIEW_ICON_SIZE} />
				<p className="preview-empty-title">{t('preview.noPreview', { extension: extension.toUpperCase() })}</p>
				<button type="button" className="button" onClick={() => onDownload(file)}>
					<Download size={ICON_SIZE} aria-hidden="true" />
					{t('folders.download')}
				</button>
			</div>
		</div>
	);
}

// While the content is on its way, or when it will not come: the download stays one click away.
function ContentState({ file, onDownload, content, maxBytes }: ContentStateProps): ReactElement {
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
				<button type="button" className="button" onClick={() => onDownload(file)}>
					<Download size={ICON_SIZE} aria-hidden="true" />
					{t('folders.download')}
				</button>
			</div>
		</div>
	);
}
