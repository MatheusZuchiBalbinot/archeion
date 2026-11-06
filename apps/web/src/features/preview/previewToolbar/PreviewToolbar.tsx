import { ChevronLeft, ChevronRight, Download, Maximize, Minimize, Pause, PencilLine, Play, X } from 'lucide-react';
import type { MouseEvent, ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import IconButton from '@/components/ui/IconButton';
import { ICON_SIZE } from '@/constants/archeion';
import dialogsStyles from '@/styles/modules/dialogs.module.css';
import previewStyles from '@/styles/modules/preview.module.css';

import styles from './PreviewToolbar.module.css';

type PreviewToolbarProps = {
	readonly index: number;
	readonly total: number;
	readonly isImage: boolean;
	readonly canEdit: boolean;
	readonly isPlaying: boolean;
	readonly isFullscreen: boolean;
	readonly onGoTo: (index: number) => void;
	readonly onTogglePlaying: () => void;
	readonly onToggleFullscreen: (event: MouseEvent<HTMLButtonElement>) => void;
	readonly onEdit: () => void;
	readonly onDownload: () => void;
	readonly onClose: () => void;
};

type PositionControlsProps = {
	readonly index: number;
	readonly total: number;
	readonly onGoTo: (index: number) => void;
};

type FullscreenButtonProps = {
	readonly isFullscreen: boolean;
	readonly onToggle: (event: MouseEvent<HTMLButtonElement>) => void;
};

export default function PreviewToolbar({
	index,
	total,
	isImage,
	canEdit,
	isPlaying,
	isFullscreen,
	onGoTo,
	onTogglePlaying,
	onToggleFullscreen,
	onEdit,
	onDownload,
	onClose,
}: PreviewToolbarProps): ReactElement {
	const { t } = useTranslation();
	const hasSeveral = total > 1;

	return (
		<div className={previewStyles.previewToolbar}>
			{hasSeveral && <PositionControls index={index} total={total} onGoTo={onGoTo} />}
			{isImage && hasSeveral && (
				<IconButton
					label={t(isPlaying ? 'viewer.pause' : 'viewer.play')}
					icon={isPlaying ? Pause : Play}
					isPressed={isPlaying}
					onClick={onTogglePlaying}
				/>
			)}
			{isImage && <FullscreenButton isFullscreen={isFullscreen} onToggle={onToggleFullscreen} />}
			{canEdit && <IconButton label={t('editor.edit')} icon={PencilLine} onClick={onEdit} />}
			<IconButton label={t('folders.download')} icon={Download} onClick={onDownload} />
			<IconButton label={t('viewer.close')} icon={X} onClick={onClose} />
		</div>
	);
}

function PositionControls({ index, total, onGoTo }: PositionControlsProps): ReactElement {
	const { t } = useTranslation();

	return (
		<>
			<IconButton label={t('viewer.previous')} icon={ChevronLeft} isDisabled={index === 0} onClick={() => onGoTo(index - 1)} />
			<p className={dialogsStyles.viewerPosition}>{t('viewer.position', { current: index + 1, total })}</p>
			<IconButton label={t('viewer.next')} icon={ChevronRight} isDisabled={index === total - 1} onClick={() => onGoTo(index + 1)} />
			<span className={styles.previewToolbarDivider} aria-hidden="true" />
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
			<Icon size={ICON_SIZE.md} aria-hidden="true" />
		</button>
	);
}
