import { Info } from 'lucide-react';
import { useId, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { FileDto, PhotoDto } from '@archeion/shared';

import Thumbnail from '@/components/drive/Thumbnail';
import IconButton from '@/components/ui/IconButton';
import type { DayGroup } from '@/domain/dayGroups';

import type { PhotoLayout, PhotoSize } from '../photoView';

type PhotoGroupProps = {
	readonly group: DayGroup<PhotoDto>;
	readonly title: string;
	readonly layout: PhotoLayout;
	readonly size: PhotoSize;
	readonly dateFormat: Intl.DateTimeFormat;
	readonly onOpen: (file: FileDto) => void;
	readonly onShowDetails: (file: FileDto) => void;
};

type PhotoTileProps = {
	readonly photo: PhotoDto;
	readonly dateFormat: Intl.DateTimeFormat;
	readonly onOpen: (file: FileDto) => void;
	readonly onShowDetails: (file: FileDto) => void;
};

const ICON_SIZE = 28;

// One day, month or year of photos: its name and count, then the photos in the chosen layout.
export default function PhotoGroup({ group, title, layout, size, dateFormat, onOpen, onShowDetails }: PhotoGroupProps): ReactElement {
	const { t } = useTranslation();
	const headingId = useId();

	return (
		<section className="photo-month" aria-labelledby={headingId}>
			<h2 id={headingId} className="photo-month-title">
				{title}
				<span className="photo-month-count">{t('photos.count', { count: group.items.length })}</span>
			</h2>
			<ul className="photo-grid" data-layout={layout} data-size={size}>
				{group.items.map((photo) => (
					<PhotoTile key={photo.item.node.id} photo={photo} dateFormat={dateFormat} onOpen={onOpen} onShowDetails={onShowDetails} />
				))}
			</ul>
		</section>
	);
}

// A photo that opens the viewer, with its name and date over it on hover or focus, and a button for
// its details. The caption repeats the button's name, so screen readers skip it.
function PhotoTile({ photo, dateFormat, onOpen, onShowDetails }: PhotoTileProps): ReactElement | null {
	const { t } = useTranslation();
	const { node } = photo.item;

	if (node.kind !== 'file') {
		return null;
	}

	const shownAt = new Date(photo.takenAt ?? node.createdAt);

	return (
		<li className="photo-item">
			<button type="button" className="photo-tile" aria-label={t('viewer.openLabel', { name: node.name })} onClick={() => onOpen(node)}>
				<Thumbnail file={node} iconSize={ICON_SIZE} />
			</button>
			<span className="photo-caption" aria-hidden="true">
				<span className="photo-caption-name">{node.name}</span>
				<span className="photo-caption-date">{dateFormat.format(shownAt)}</span>
			</span>
			<span className="photo-details">
				<IconButton label={t('photos.detailsOf', { name: node.name })} icon={Info} onClick={() => onShowDetails(node)} />
			</span>
		</li>
	);
}
