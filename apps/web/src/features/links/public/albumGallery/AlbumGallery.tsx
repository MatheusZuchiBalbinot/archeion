import { ChevronLeft, ChevronRight, Download, FileText, X } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { IMAGE_TYPE_PREFIX, type AlbumAccess, type AlbumFile } from '@archeion/shared';

import IconButton from '@/components/ui/IconButton';
import Dialog from '@/components/ui/overlays/dialog/Dialog';
import { ICON_SIZE } from '@/constants/archeion';
import { isSafeLink } from '@/features/preview/domain/safeLink/safeLink';
import { useArrowKeys } from '@/features/preview/useArrowKeys';
import { cx } from '@/lib/cx';
import { formatBytes } from '@/lib/format/formatBytes';
import { localeOf } from '@/lib/format/locale';
import dialogsStyles from '@/styles/modules/dialogs.module.css';

import styles from './AlbumGallery.module.css';

type AlbumGalleryProps = {
	readonly album: AlbumAccess;
};

type PhotoViewerProps = {
	readonly photos: ReadonlyArray<AlbumFile>;
	readonly index: number;
	readonly onIndexChange: (index: number) => void;
	readonly onClose: () => void;
};

/**
 * The links come signed from the API and are followed only when they are http(s).
 */
export default function AlbumGallery({ album }: AlbumGalleryProps): ReactElement {
	const { t, i18n } = useTranslation();
	const locale = localeOf(i18n);
	const [viewing, setViewing] = useState<number | null>(null);
	const files = album.files.filter((file) => isSafeLink(file.url));
	const photos = files.filter(isPhoto);
	const others = files.filter((file) => !isPhoto(file));
	const cover = photos.find((photo) => photo.id === album.coverId) ?? null;

	return (
		<div className={styles.album}>
			{/* The cover opens the album; the same photo is in the grid below, to open large. */}
			{cover !== null && <img className={styles.albumCover} src={cover.url} alt="" decoding="async" />}
			<header className={styles.albumHeader}>
				<p className="page-eyebrow">{t('albums.public.eyebrow')}</p>
				<h1 tabIndex={-1} className="page-title">
					{album.name}
				</h1>
				{album.description !== null && <p className={styles.albumDescription}>{album.description}</p>}
				<p className="page-desc">{t('albums.public.count', { count: files.length })}</p>
			</header>
			{files.length === 0 && <p className="muted">{t('albums.public.empty')}</p>}
			{photos.length > 0 && (
				<ul className={styles.albumGrid} aria-label={t('albums.public.photos')}>
					{photos.map((photo, index) => (
						<li key={photo.id}>
							<button
								type="button"
								className={styles.albumTile}
								aria-label={t('albums.public.view', { name: photo.name })}
								onClick={() => setViewing(index)}
							>
								<img src={photo.url} alt="" loading="lazy" decoding="async" />
							</button>
						</li>
					))}
				</ul>
			)}
			{others.length > 0 && (
				<ul className={cx('card', styles.albumFiles)} aria-label={t('albums.public.files')}>
					{others.map((file) => (
						<li key={file.id}>
							<FileText size={ICON_SIZE.md} aria-hidden="true" />
							<span className={styles.albumFileName}>{file.name}</span>
							<span className={styles.albumFileSize}>{formatBytes(file.sizeBytes, locale)}</span>
							<a
								className="button button-secondary"
								href={file.url}
								aria-label={t('albums.public.download', { name: file.name })}
							>
								<Download size={ICON_SIZE.md} aria-hidden="true" />
								{t('shares.public.download')}
							</a>
						</li>
					))}
				</ul>
			)}
			{viewing !== null && (
				<PhotoViewer photos={photos} index={viewing} onIndexChange={setViewing} onClose={() => setViewing(null)} />
			)}
		</div>
	);
}

// One photo large, in a dialog, with the way to the one before and after and its download.
function PhotoViewer({ photos, index, onIndexChange, onClose }: PhotoViewerProps): ReactElement | null {
	const { t } = useTranslation();
	const photo = photos[index];
	const hasPrevious = index > 0;
	const hasNext = index < photos.length - 1;

	function goTo(next: number): void {
		onIndexChange(Math.min(photos.length - 1, Math.max(0, next)));
	}

	useArrowKeys(
		() => goTo(index - 1),
		() => goTo(index + 1),
	);

	if (photo === undefined) {
		return null;
	}

	return (
		<Dialog title={photo.name} size="wide" onClose={onClose}>
			<div className={cx('viewer-controls', styles.albumViewerControls)}>
				<IconButton
					label={t('viewer.previous')}
					icon={ChevronLeft}
					isDisabled={!hasPrevious}
					onClick={() => goTo(index - 1)}
				/>
				<p className={dialogsStyles.viewerPosition}>
					{t('viewer.position', { current: index + 1, total: photos.length })}
				</p>
				<IconButton
					label={t('viewer.next')}
					icon={ChevronRight}
					isDisabled={!hasNext}
					onClick={() => goTo(index + 1)}
				/>
				<a className="button button-secondary" href={photo.url}>
					<Download size={ICON_SIZE.md} aria-hidden="true" />
					{t('shares.public.download')}
				</a>
				<IconButton label={t('viewer.close')} icon={X} onClick={onClose} />
			</div>
			<div className={styles.albumViewerStage}>
				<img src={photo.url} alt={photo.name} />
			</div>
		</Dialog>
	);
}

function isPhoto(file: AlbumFile): boolean {
	return file.contentType.startsWith(IMAGE_TYPE_PREFIX);
}
