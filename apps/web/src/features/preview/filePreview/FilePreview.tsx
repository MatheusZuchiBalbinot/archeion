import { useEffect, useState, type MouseEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { FileDto, PreviewKind } from '@archeion/shared';

import { useToast } from '@/components/toast/toastContext';
import ConfirmDialog from '@/components/ui/overlays/confirmDialog/ConfirmDialog';
import Dialog from '@/components/ui/overlays/dialog/Dialog';
import { FILE_PREVIEW } from '@/constants/archeion';
import { useRecordFileAccess } from '@/features/items/data/useRecordFileAccess';
import { useSpotlight } from '@/features/items/spotlight/spotlightContext';
import { formatBytes } from '@/lib/formatBytes';
import { localeOf } from '@/lib/locale';
import previewStyles from '@/styles/modules/preview.module.css';

import { previewKindOf } from '../domain/previewKind/previewKind';
import PreviewContent from '../previewContent/PreviewContent';
import { previewSourceOf } from '../previewSource';
import PreviewToolbar from '../previewToolbar/PreviewToolbar';
import FileEditor from '../readers/FileEditor';
import { useArrowKeys } from '../useArrowKeys';
import { TEXT_PREVIEW_MAX_BYTES } from '../useFileContent';
import { useEditGuard } from './useEditGuard';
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

const EDITABLE_KINDS: ReadonlySet<PreviewKind | 'none'> = new Set(['text', 'markdown', 'csv']);

export default function FilePreview({ files, startIndex, onDownload, onClose }: FilePreviewProps): ReactElement | null {
	const { t, i18n } = useTranslation();
	const { showToast } = useToast();
	const { markItems } = useSpotlight();
	const recordAccess = useRecordFileAccess();
	const [index, setIndex] = useState(startIndex);
	// Files saved from the editor here: the page's list catches up on its own, the preview at once.
	const [savedFiles, setSavedFiles] = useState<ReadonlyMap<string, FileDto>>(new Map());
	const [isPlaying, setIsPlaying] = useState(false);
	const editGuard = useEditGuard();
	const fullscreen = useFullscreen();
	const listed = files[index];
	const file = listed === undefined ? undefined : (savedFiles.get(listed.id) ?? listed);
	const locale = localeOf(i18n);
	const kind = file === undefined ? 'none' : previewKindOf(file.name);
	const isEditable = file !== undefined && EDITABLE_KINDS.has(kind) && file.sizeBytes <= TEXT_PREVIEW_MAX_BYTES;

	const listedId = listed?.id;

	// Each file shown goes into its history as viewed; the API keeps one line per stretch of time.
	useEffect(() => {
		if (listedId === undefined) {
			return;
		}

		recordAccess(listedId, 'viewed');
	}, [listedId, recordAccess]);

	// The list behind points out the file seen last, which the arrows may have moved away from the one opened.
	function close(): void {
		if (listedId !== undefined) {
			markItems([listedId]);
		}

		onClose();
	}

	function goTo(next: number): void {
		editGuard.leave(() => setIndex(Math.min(files.length - 1, Math.max(0, next))));
	}

	function handleSaved(saved: FileDto): void {
		if (listedId !== undefined) {
			setSavedFiles((current) => new Map(current).set(listedId, saved));
		}

		editGuard.finishEditing();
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
		'[data-preview-stage]',
		() => goTo(index - 1),
		() => goTo(index + 1),
	);
	useSlideshow(isPlaying && !editGuard.isEditing, String(index), playNext);

	if (file === undefined) {
		return null;
	}

	return (
		<>
			<Dialog title={file.name} size="wide" onClose={() => editGuard.leave(close)}>
				<p className={previewStyles.previewMeta}>{formatBytes(file.sizeBytes, locale)}</p>
				<PreviewToolbar
					index={index}
					total={files.length}
					isImage={kind === FILE_PREVIEW.image}
					canEdit={isEditable && !editGuard.isEditing}
					isPlaying={isPlaying}
					isFullscreen={fullscreen.isFullscreen}
					onGoTo={goTo}
					onTogglePlaying={() => setIsPlaying(!isPlaying)}
					onToggleFullscreen={toggleFullscreen}
					onEdit={editGuard.startEditing}
					onDownload={() => onDownload(file)}
					onClose={() => editGuard.leave(close)}
				/>
				{editGuard.isEditing ? (
					<FileEditor
						key={file.id}
						file={file}
						isMarkdown={kind === FILE_PREVIEW.markdown}
						onDirtyChange={editGuard.setIsDirty}
						onSaved={handleSaved}
						onCancel={() => editGuard.leave(() => undefined)}
					/>
				) : (
					// Keyed by the file: going to the next one starts its content fresh.
					<PreviewContent key={file.id} source={previewSourceOf(file)} onDownload={() => onDownload(file)} />
				)}
			</Dialog>
			{editGuard.hasPendingLeave && (
				<ConfirmDialog
					title={t('editor.discardTitle')}
					confirmLabel={t('editor.discard')}
					onConfirm={editGuard.discardAndLeave}
					onClose={editGuard.stay}
				>
					<p>{t('editor.discardText', { name: file.name })}</p>
				</ConfirmDialog>
			)}
		</>
	);
}
