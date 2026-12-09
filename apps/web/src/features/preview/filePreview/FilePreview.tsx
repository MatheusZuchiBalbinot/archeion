import { useContext, useState, type MouseEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { FileDto } from '@archeion/shared';

import { useToast } from '@/components/toast/toastContext';
import ConfirmDialog from '@/components/ui/overlays/confirmDialog/ConfirmDialog';
import Dialog from '@/components/ui/overlays/dialog/Dialog';
import { FILE_PREVIEW } from '@/constants/archeion';
import type { NodeActions } from '@/features/items/nodeActions';
import { NodeActionsContext } from '@/features/items/nodeActionsContext';
import { useSpotlight } from '@/features/items/spotlight/spotlightContext';
import type { PreviewDialog } from '@/features/items/useNodeActions/useNodeActions';
import { formatBytes } from '@/lib/format/formatBytes';
import { localeOf } from '@/lib/format/locale';
import previewStyles from '@/styles/modules/preview.module.css';

import PreviewContent from '../previewContent/PreviewContent';
import PreviewItemActions from '../PreviewItemActions';
import { previewSourceOf } from '../previewSource';
import PreviewToolbar from '../previewToolbar/PreviewToolbar';
import FileEditor from '../readers/FileEditor';
import { useArrowKeys } from '../useArrowKeys';
import { useEditGuard } from './useEditGuard';
import { useFullscreen } from './useFullscreen';
import { usePreviewedFile } from './usePreviewedFile';
import { usePreviewTrashKey } from './usePreviewTrashKey';
import { useRecordView } from './useRecordView';
import { useSlideshow } from './useSlideshow';
import { useSwipe } from './useSwipe';

type FilePreviewProps = {
	// The files of the page, in its order, the one to open on, and where to say which is on screen.
	readonly dialog: PreviewDialog;
	readonly onDownload: (file: FileDto) => void;
	readonly onClose: () => void;
};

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
	const itemActions = useContext(NodeActionsContext);
	const [isPlaying, setIsPlaying] = useState(false);
	const editGuard = useEditGuard(dialog.isEditing);
	const fullscreen = useFullscreen();
	const previewed = usePreviewedFile(dialog);
	const { index, listedId, file, nextImageIndex, neighbour, show } = previewed;

	useRecordView(listedId);

	// The list behind points out the file seen last, which the arrows may have moved away from the one opened.
	function close(): void {
		if (listedId !== null) {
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

	function goTo(next: number): void {
		const target = dialog.files[Math.min(dialog.files.length - 1, Math.max(0, next))];

		if (target !== undefined) {
			editGuard.leave(() => show(target));
		}
	}

	// The last file closes the preview.
	function trashShown(): void {
		const canTrash = file !== null && itemActions !== null;

		if (!canTrash) {
			return;
		}

		if (neighbour === null) {
			onClose();
		} else {
			show(neighbour);
		}

		itemActions.onTrash(file);
	}

	function handleSaved(saved: FileDto): void {
		previewed.keepSaved(saved);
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

	if (file === null) {
		return null;
	}

	return (
		<>
			<Dialog title={file.name} size="wide" shouldStartOnTitle onClose={() => editGuard.leave(close)}>
				<p className={previewStyles.previewMeta}>{formatBytes(file.sizeBytes, localeOf(i18n))}</p>
				<PreviewToolbar
					index={index}
					total={dialog.files.length}
					isImage={previewed.kind === FILE_PREVIEW.image}
					canEdit={previewed.isEditable && !editGuard.isEditing}
					isPlaying={isPlaying}
					hasNextImage={nextImageIndex !== null}
					fullscreen={fullscreen}
					onGoTo={goTo}
					onTogglePlaying={() => setIsPlaying(!isPlaying)}
					onToggleFullscreen={toggleFullscreen}
					onEdit={editGuard.startEditing}
					onDownload={() => onDownload(file)}
					onClose={() => editGuard.leave(close)}
					itemActions={
						editGuard.isEditing
							? null
							: itemActionsOf({ file, actions: itemActions, onTrash: trashShown, onLeave: closeThen })
					}
				/>
				{editGuard.isEditing ? (
					<FileEditor
						key={file.id}
						file={file}
						isMarkdown={previewed.kind === FILE_PREVIEW.markdown}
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

function itemActionsOf({ file, actions, onTrash, onLeave }: ItemActionsInput): ReactElement | null {
	return actions === null ? null : (
		<PreviewItemActions file={file} actions={actions} onTrash={onTrash} onLeave={onLeave} />
	);
}
