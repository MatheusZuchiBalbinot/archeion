import { ChevronLeft, ChevronRight, Download, Maximize, Minimize, Pause, PencilLine, Play, X } from 'lucide-react';
import { useEffect, useState, type MouseEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { FileDto } from '@archeion/shared';

import { useSpotlight } from '@/components/spotlight/spotlightContext';
import { useToast } from '@/components/toast/toastContext';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import Dialog from '@/components/ui/Dialog';
import IconButton from '@/components/ui/IconButton';
import { previewKindOf } from '@/domain/preview/previewKind';
import { useRecordFileAccess } from '@/hooks/useRecordFileAccess';
import { formatBytes } from '@/lib/formatBytes';

import FileEditor from './FileEditor';
import PreviewContent from './PreviewContent';
import { previewSourceOf } from './previewSource';
import { useArrowKeys } from './useArrowKeys';
import { TEXT_PREVIEW_MAX_BYTES } from './useFileContent';
import { useFullscreen } from './useFullscreen';
import { useSlideshow } from './useSlideshow';
import { useSwipe } from './useSwipe';

type FilePreviewProps = {
	// The files of the page, in its order, and the one to open on.
	readonly files: ReadonlyArray<FileDto>;
	readonly startIndex: number;
	readonly onDownload: (file: FileDto) => void;
	readonly onClose: () => void;
};

const FULLSCREEN_ICON_SIZE = 16;

type FullscreenButtonProps = {
	readonly isFullscreen: boolean;
	readonly onToggle: (event: MouseEvent<HTMLButtonElement>) => void;
};

/**
 * A file seen without downloading it: an image, a PDF, text, Markdown or a CSV table, and the
 * details with a download button for what the browser cannot show. The arrows (or the buttons)
 * go through the page's other files; Escape closes.
 */
// oxlint-disable-next-line complexity -- Over the limit before the limit came in: split it the next time it changes.
export default function FilePreview({ files, startIndex, onDownload, onClose }: FilePreviewProps): ReactElement | null {
	const { t, i18n } = useTranslation();
	const { showToast } = useToast();
	const { markItems } = useSpotlight();
	const recordAccess = useRecordFileAccess();
	const [index, setIndex] = useState(startIndex);
	// Files saved from the editor here: the page's list catches up on its own, the preview at once.
	const [savedFiles, setSavedFiles] = useState<ReadonlyMap<string, FileDto>>(new Map());
	const [isEditing, setIsEditing] = useState(false);
	const [isDirty, setIsDirty] = useState(false);
	// Where the person wanted to go while the editor had changes, until they confirm or stay.
	const [pendingLeave, setPendingLeave] = useState<(() => void) | null>(null);
	const [isPlaying, setIsPlaying] = useState(false);
	const fullscreen = useFullscreen();
	const listed = files[index];
	const file = listed === undefined ? undefined : (savedFiles.get(listed.id) ?? listed);
	const hasPrevious = index > 0;
	const hasNext = index < files.length - 1;
	const locale = i18n.resolvedLanguage ?? i18n.language;
	const kind = file === undefined ? 'none' : previewKindOf(file.name);
	const isEditable = (kind === 'text' || kind === 'markdown' || kind === 'csv') && file !== undefined && file.sizeBytes <= TEXT_PREVIEW_MAX_BYTES;

	const listedId = listed?.id;

	// Each file shown goes into its history as viewed; the API keeps one line per stretch of time.
	useEffect(() => {
		if (listedId === undefined) {
			return;
		}

		recordAccess(listedId, 'viewed');
	}, [listedId, recordAccess]);

	// Leaving the file (another one, or closing) asks first when the editor has unsaved changes.
	function leave(action: () => void): void {
		if (isEditing && isDirty) {
			setPendingLeave(() => action);

			return;
		}

		setIsEditing(false);
		action();
	}

	function discardAndLeave(): void {
		const action = pendingLeave;

		setPendingLeave(null);
		setIsDirty(false);
		setIsEditing(false);
		action?.();
	}

	// The list behind points out the file seen last, which the arrows may have moved away from the one opened.
	function close(): void {
		if (listed !== undefined) {
			markItems([listed.id]);
		}

		onClose();
	}

	function goTo(next: number): void {
		leave(() => setIndex(Math.min(files.length - 1, Math.max(0, next))));
	}

	function handleSaved(saved: FileDto): void {
		const editedId = listed?.id;

		if (editedId !== undefined) {
			setSavedFiles((current) => new Map(current).set(editedId, saved));
		}

		setIsEditing(false);
		showToast({ tone: 'success', message: t('editor.saved', { name: saved.name }) });
	}

	// The slideshow stops at the last file rather than starting over.
	function playNext(): void {
		if (index >= files.length - 1) {
			setIsPlaying(false);

			return;
		}

		goTo(index + 1);
	}

	function toggleFullscreen(event: MouseEvent<HTMLButtonElement>): void {
		fullscreen.toggle(event.currentTarget, 'dialog');
	}

	useArrowKeys(
		() => goTo(index - 1),
		() => goTo(index + 1),
	);
	useSwipe(
		'.preview-stage',
		() => goTo(index - 1),
		() => goTo(index + 1),
	);
	useSlideshow(isPlaying && !isEditing, String(index), playNext);

	if (file === undefined) {
		return null;
	}

	return (
		<>
			<Dialog title={file.name} size="wide" onClose={() => leave(close)}>
				<p className="preview-meta">{formatBytes(file.sizeBytes, locale)}</p>
				{/* One slim bar over the file: going through the page's files, downloading, closing. */}
				<div className="preview-toolbar">
					{files.length > 1 && (
						<>
							<IconButton label={t('viewer.previous')} icon={ChevronLeft} isDisabled={!hasPrevious} onClick={() => goTo(index - 1)} />
							<p className="viewer-position">{t('viewer.position', { current: index + 1, total: files.length })}</p>
							<IconButton label={t('viewer.next')} icon={ChevronRight} isDisabled={!hasNext} onClick={() => goTo(index + 1)} />
							<span className="preview-toolbar-divider" aria-hidden="true" />
						</>
					)}
					{kind === 'image' && files.length > 1 && (
						<IconButton
							label={t(isPlaying ? 'viewer.pause' : 'viewer.play')}
							icon={isPlaying ? Pause : Play}
							isPressed={isPlaying}
							onClick={() => setIsPlaying(!isPlaying)}
						/>
					)}
					{kind === 'image' && <FullscreenButton isFullscreen={fullscreen.isFullscreen} onToggle={toggleFullscreen} />}
					{isEditable && !isEditing && <IconButton label={t('editor.edit')} icon={PencilLine} onClick={() => setIsEditing(true)} />}
					<IconButton label={t('folders.download')} icon={Download} onClick={() => onDownload(file)} />
					<IconButton label={t('viewer.close')} icon={X} onClick={() => leave(close)} />
				</div>
				{isEditing ? (
					<FileEditor
						key={file.id}
						file={file}
						isMarkdown={kind === 'markdown'}
						onDirtyChange={setIsDirty}
						onSaved={handleSaved}
						onCancel={() => leave(() => undefined)}
					/>
				) : (
					// Keyed by the file: going to the next one starts its content fresh.
					<PreviewContent key={file.id} source={previewSourceOf(file)} onDownload={() => onDownload(file)} />
				)}
			</Dialog>
			{pendingLeave !== null && (
				<ConfirmDialog
					title={t('editor.discardTitle')}
					confirmLabel={t('editor.discard')}
					onConfirm={discardAndLeave}
					onClose={() => setPendingLeave(null)}
				>
					<p>{t('editor.discardText', { name: file.name })}</p>
				</ConfirmDialog>
			)}
		</>
	);
}

// The one icon button that needs its click event: full screen applies to the dialog around it.
function FullscreenButton({ isFullscreen, onToggle }: FullscreenButtonProps): ReactElement {
	const { t } = useTranslation();
	const label = t(isFullscreen ? 'viewer.exitFullscreen' : 'viewer.fullscreen');
	const Icon = isFullscreen ? Minimize : Maximize;

	return (
		<button
			type="button"
			className="button button-quiet button-icon"
			aria-label={label}
			data-tooltip={label}
			aria-pressed={isFullscreen}
			onClick={onToggle}
		>
			<Icon size={FULLSCREEN_ICON_SIZE} aria-hidden="true" />
		</button>
	);
}
