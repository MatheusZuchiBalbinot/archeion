import { MoreHorizontal } from 'lucide-react';
import { useId, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { NODE_KIND, type FileDto, type PhotoDto } from '@archeion/shared';

import Menu from '@/components/ui/overlays/menu/Menu';
import { ICON_SIZE } from '@/constants/archeion';
import { menuItemsOf } from '@/features/items/nodeActions';
import { useItemActions } from '@/features/items/nodeActionsContext';
import Thumbnail from '@/features/items/thumbnail/Thumbnail';
import { cameraClockOf } from '@/lib/cameraClock';

import type { DayGroup } from '../dayGroups/dayGroups';
import type { PhotoLayout, PhotoSize } from '../photoView';
import styles from './PhotoGroup.module.css';
import { useGroupWindow } from './useGroupWindow';

type PhotoGroupProps = {
	readonly group: DayGroup<PhotoDto>;
	readonly title: string;
	readonly layout: PhotoLayout;
	readonly size: PhotoSize;
	readonly dateFormat: Intl.DateTimeFormat;
	readonly onOpen: (file: FileDto) => void;
	// How many of its first photos are above the fold.
	readonly priorityCount: number;
};

type PhotoTileProps = {
	readonly photo: PhotoDto;
	readonly isPriority: boolean;
	readonly dateFormat: Intl.DateTimeFormat;
	readonly onOpen: (file: FileDto) => void;
};

// One day, month or year of photos: its name and count, then the photos in the chosen layout.
export default function PhotoGroup({ group, title, layout, size, dateFormat, onOpen, priorityCount }: PhotoGroupProps): ReactElement {
	const { t } = useTranslation();
	const headingId = useId();
	const { sectionRef, gridRef, isShown, heldHeight } = useGroupWindow<HTMLElement, HTMLUListElement>();

	return (
		<section ref={sectionRef} className={styles.photoMonth} aria-labelledby={headingId}>
			<h2 id={headingId} className={styles.photoMonthTitle}>
				{title}
				<span className={styles.photoMonthCount}>{t('photos.count', { count: group.items.length })}</span>
			</h2>
			{isShown ? (
				<ul ref={gridRef} className={styles.photoGrid} data-layout={layout} data-size={size}>
					{group.items.map((photo, index) => (
						<PhotoTile key={photo.item.node.id} photo={photo} isPriority={index < priorityCount} dateFormat={dateFormat} onOpen={onOpen} />
					))}
				</ul>
			) : (
				// The photos' place while they are far from the screen, so the page keeps its length.
				<div aria-hidden="true" style={{ height: heldHeight ?? undefined }} />
			)}
		</section>
	);
}

// A photo that opens the viewer, with its name and date over it on hover or focus, and the actions of
// any item (details, star, collection, rename, move, trash). The caption repeats the button's name,
// so screen readers skip it.
function PhotoTile({ photo, isPriority, dateFormat, onOpen }: PhotoTileProps): ReactElement | null {
	const actions = useItemActions();
	const { t } = useTranslation();
	const { node } = photo.item;

	if (node.kind !== NODE_KIND.file) {
		return null;
	}

	const shownAt = photo.takenAt === null ? new Date(node.createdAt) : cameraClockOf(photo.takenAt);

	return (
		<li className={styles.photoItem}>
			<button type="button" className={styles.photoTile} aria-label={t('viewer.openLabel', { name: node.name })} onClick={() => onOpen(node)}>
				<Thumbnail file={node} iconSize={ICON_SIZE.display} signed={photo.image} isPriority={isPriority} />
			</button>
			<span className={styles.photoCaption} aria-hidden="true">
				<span className={styles.photoCaptionName}>{node.name}</span>
				<span className={styles.photoCaptionDate}>{dateFormat.format(shownAt)}</span>
			</span>
			<span className={styles.photoDetails}>
				<Menu
					label={t('folders.actionsLabel', { name: node.name })}
					tooltip={t('folders.actionsLabel', { name: node.name })}
					triggerClassName="button button-quiet button-icon"
					trigger={<MoreHorizontal size={ICON_SIZE.md} aria-hidden="true" />}
					placement="below-end"
					items={() => menuItemsOf(node, actions, t)}
				/>
			</span>
		</li>
	);
}
