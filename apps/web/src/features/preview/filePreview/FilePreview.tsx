import { useContext, useEffect, useState, type MouseEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { FileDto, PreviewKind } from '@archeion/shared';

import { useToast } from '@/components/toast/toastContext';
import ConfirmDialog from '@/components/ui/overlays/confirmDialog/ConfirmDialog';
import Dialog from '@/components/ui/overlays/dialog/Dialog';
import { FILE_PREVIEW } from '@/constants/archeion';
import { useRecordFileAccess } from '@/features/items/data/useRecordFileAccess';
import type { NodeActions } from '@/features/items/nodeActions';
import { NodeActionsContext } from '@/features/items/nodeActionsContext';
import { useSpotlight } from '@/features/items/spotlight/spotlightContext';
import type { PreviewDialog } from '@/features/items/useNodeActions/useNodeActions';
import { formatBytes } from '@/lib/formatBytes';
import { localeOf } from '@/lib/locale';
import previewStyles from '@/styles/modules/preview.module.css';

import { nextImageIndexOf, previewKindOf } from '../domain/previewKind/previewKind';
import PreviewContent from '../previewContent/PreviewContent';
import PreviewItemActions from '../PreviewItemActions';
import { previewSourceOf } from '../previewSource';
import PreviewToolbar from '../previewToolbar/PreviewToolbar';
import FileEditor from '../readers/FileEditor';
import { useArrowKeys } from '../useArrowKeys';
import { TEXT_PREVIEW_MAX_BYTES } from '../useFileContent';
import { useEditGuard } from './useEditGuard';
import { useFullscreen } from './useFullscreen';
import { usePreviewTrashKey } from './usePreviewTrashKey';
import { useSlideshow } from './useSlideshow';
import { useSwipe } from './useSwipe';

type FilePreviewProps = {
	// The files of the page, in its order, the one to open on, and where to say which is on screen.
	readonly dialog: PreviewDialog;
	readonly onDownload: (file: FileDto) => void;
	readonly onClose: () => void;
};

const EDITABLE_KINDS: ReadonlySet<PreviewKind | 'none'> = new Set(['text', 'markdown', 'csv']);

type ItemActionsInput = {
	readonly file: FileDto;
	readonly actions: NodeActions | null;
	readonly onTrash: () => void;
	readonly onLeave: (then: () => void) => void;
};

export default function FilePreview({ dialog, onDownload, onClose }: FilePreviewProps): ReactElement | null {
	const { t, i18n } = useTranslation();
	const { showToast } = useToast();
	const { markItems } = useSpotlight();
	const recordAccess = useRecordFileAccess();
	const { files, onShow } = dialog;
	// By id, not position: a file leaving the list (to the trash) does not shift what is on screen.
	const [currentId, setCurrentId] = useState(files[dialog.startIndex]?.id);
	const index = Math.max(
		0,
		files.findIndex((candidate) => candidate.id === currentId),
	);
	const itemActions = useContext(NodeActionsContext);
	// Files saved from the editor here: the page's list catches up on its own, the preview at once.
	const [savedFiles, setSavedFiles] = useState<ReadonlyMap<string, FileDto>>(new Map());
	const [isPlaying, setIsPlaying] = useState(false);
	const editGuard = useEditGuard(dialog.isEditing);
	const fullscreen = useFullscreen();
	const listed = files[index];
	const file = listed === undefined ? undefined : (savedFiles.get(listed.id) ?? listed);
	const locale = localeOf(i18n);
	const kind = file === undefined ? 'none' : previewKindOf(file.name);
	const nextImageIndex = nextImageIndexOf(
		files.map((candidate) => candidate.name),
		index,
	);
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

	function closeThen(then: () => void): void {
		editGuard.leave(() => {
			close();
			then();
		});
	}

	function show(target: FileDto): void {
		setCurrentId(target.id);
		onShow(target.id);
	}

	function goTo(next: number): void {
		const target = files[Math.min(files.length - 1, Math.max(0, next))];

		if (target !== undefined) {
			editGuard.leave(() => show(target));
		}
	}

	// The next file takes its place (the one before, at the end); the last one closes the preview.
	function trashShown(): void {
		if (file === undefined || itemActions === null) {
			return;
		}

		const neighbour = files[index + 1] ?? files[index - 1];

		if (neighbour === undefined) {
			onClose();
		} else {
			show(neighbour);
		}

		itemActions.onTrash(file);
	}

	function handleSaved(saved: FileDto): void {
		if (listedId !== undefined) {
			setSavedFiles((current) => new Map(current).set(listedId, saved));
		}

		editGuard.finishEditing();
		showToast({ tone: 'success', message: t('editor.saved', { name: saved.name }) });
	}

	// The slideshow goes through the images only, and stops after the last rather than starting over.
	function playNext(): void {
		if (nextImageIndex === null) {
			setIsPlaying(false);

			return;
		}

		goTo(nextImageIndex);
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
	usePreviewTrashKey(!editGuard.isEditing && itemActions !== null, trashShown);

	if (file === undefined) {
		return null;
	}

	return (
		<>
			<Dialog title={file.name} size="wide" shouldStartOnTitle onClose={() => editGuard.leave(close)}>
				<p className={previewStyles.previewMeta}>{formatBytes(file.sizeBytes, locale)}</p>
				<PreviewToolbar
					index={index}
					total={files.length}
					isImage={kind === FILE_PREVIEW.image}
					canEdit={isEditable && !editGuard.isEditing}
					isPlaying={isPlaying}
					hasNextImage={nextImageIndex !== null}
					fullscreen={fullscreen}
					onGoTo={goTo}
					onTogglePlaying={() => setIsPlaying(!isPlaying)}
					onToggleFullscreen={toggleFullscreen}
					onEdit={editGuard.startEditing}
					onDownload={() => onDownload(file)}
					onClose={() => editGuard.leave(close)}
					itemActions={editGuard.isEditing ? null : itemActionsOf({ file, actions: itemActions, onTrash: trashShown, onLeave: closeThen })}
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

// Only where the page gives the actions of its items.
function itemActionsOf({ file, actions, onTrash, onLeave }: ItemActionsInput): ReactElement | null {
	return actions === null ? null : <PreviewItemActions file={file} actions={actions} onTrash={onTrash} onLeave={onLeave} />;
}
