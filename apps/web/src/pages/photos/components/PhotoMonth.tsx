import { useId, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { FileDto, PhotoDto } from '@archeion/shared';

import Thumbnail from '@/components/drive/Thumbnail';
import type { DayGroup } from '@/domain/dayGroups';

type PhotoMonthProps = {
	readonly month: DayGroup<PhotoDto>;
	readonly title: string;
	readonly onOpen: (file: FileDto) => void;
};

type PhotoTileProps = {
	readonly photo: PhotoDto;
	readonly onOpen: (file: FileDto) => void;
};

const ICON_SIZE = 28;

// One month of photos: its name, then the images as square tiles that open the viewer.
export default function PhotoMonth({ month, title, onOpen }: PhotoMonthProps): ReactElement {
	const headingId = useId();

	return (
		<section className="photo-month" aria-labelledby={headingId}>
			<h2 id={headingId} className="photo-month-title">
				{title}
			</h2>
			<ul className="photo-grid">
				{month.items.map((photo) => (
					<PhotoTile key={photo.item.node.id} photo={photo} onOpen={onOpen} />
				))}
			</ul>
		</section>
	);
}

function PhotoTile({ photo, onOpen }: PhotoTileProps): ReactElement | null {
	const { t } = useTranslation();
	const { node } = photo.item;

	if (node.kind !== 'file') {
		return null;
	}

	return (
		<li>
			<button type="button" className="photo-tile" aria-label={t('viewer.openLabel', { name: node.name })} onClick={() => onOpen(node)}>
				<Thumbnail file={node} iconSize={ICON_SIZE} />
			</button>
		</li>
	);
}
