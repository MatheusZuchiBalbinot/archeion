import { CalendarDays, RectangleHorizontal, Square, ZoomIn, ZoomOut } from 'lucide-react';
import { useId, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import IconButton from '@/components/ui/IconButton/IconButton';
import Select, { type SelectOption } from '@/components/ui/Select/Select';

import { PHOTO_GROUPINGS, PHOTO_SIZES, type PhotoGrouping } from '../photoView/photoView';
import type { PhotoView } from '../usePhotoView/usePhotoView';

type PhotosToolbarProps = {
	readonly view: PhotoView;
};

const ICON_SIZE = 14;

/**
 * How the photos show: grouped by day, month or year; cropped to squares or whole; and how large,
 * stepped like the zoom of a photo app.
 */
export default function PhotosToolbar({ view }: PhotosToolbarProps): ReactElement {
	const { t } = useTranslation();
	const groupingLabelId = useId();
	const groupingOptions: ReadonlyArray<SelectOption<PhotoGrouping>> = PHOTO_GROUPINGS.map((value) => ({
		value,
		label: t(`photos.grouping.${value}`),
	}));
	const sizeIndex = PHOTO_SIZES.indexOf(view.size);
	const smaller = PHOTO_SIZES[sizeIndex - 1];
	const larger = PHOTO_SIZES[sizeIndex + 1];
	const leading = (
		<>
			<CalendarDays size={ICON_SIZE} aria-hidden="true" />
			<span id={groupingLabelId}>{t('photos.grouping.label')}</span>
		</>
	);

	function showSmaller(): void {
		if (smaller !== undefined) {
			view.setSize(smaller);
		}
	}

	function showLarger(): void {
		if (larger !== undefined) {
			view.setSize(larger);
		}
	}

	return (
		<>
			<Select
				labelId={groupingLabelId}
				value={view.grouping}
				options={groupingOptions}
				onChange={view.setGrouping}
				leading={leading}
				variant="toolbar"
			/>
			<div className="view-toggle" role="group" aria-label={t('photos.layout.label')}>
				<IconButton label={t('photos.layout.square')} icon={Square} isPressed={view.layout === 'square'} onClick={() => view.setLayout('square')} />
				<IconButton
					label={t('photos.layout.original')}
					icon={RectangleHorizontal}
					isPressed={view.layout === 'original'}
					onClick={() => view.setLayout('original')}
				/>
			</div>
			<div className="view-toggle" role="group" aria-label={t('photos.size.label')}>
				<IconButton label={t('photos.size.smaller')} icon={ZoomOut} isDisabled={smaller === undefined} onClick={showSmaller} />
				<IconButton label={t('photos.size.larger')} icon={ZoomIn} isDisabled={larger === undefined} onClick={showLarger} />
			</div>
		</>
	);
}
