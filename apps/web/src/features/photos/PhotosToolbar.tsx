import { CalendarDays, RectangleHorizontal, Square, ZoomIn, ZoomOut } from 'lucide-react';
import { useId, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import IconButton from '@/components/ui/IconButton';
import Select, { type SelectOption } from '@/components/ui/select/Select';
import { ICON_SIZE, PHOTO_LAYOUT } from '@/constants/archeion';
import viewToggleStyles from '@/styles/modules/viewToggle.module.css';

import { PHOTO_GROUPINGS, PHOTO_SIZES, type PhotoGrouping } from './photoView';
import type { PhotoView } from './usePhotoView';

type PhotosToolbarProps = {
	readonly view: PhotoView;
};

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
			<CalendarDays size={ICON_SIZE.sm} aria-hidden="true" />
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
			<div className={viewToggleStyles.viewToggle} role="group" aria-label={t('photos.layout.label')}>
				<IconButton
					label={t('photos.layout.square')}
					icon={Square}
					isPressed={view.layout === PHOTO_LAYOUT.square}
					onClick={() => view.setLayout('square')}
				/>
				<IconButton
					label={t('photos.layout.original')}
					icon={RectangleHorizontal}
					isPressed={view.layout === PHOTO_LAYOUT.original}
					onClick={() => view.setLayout('original')}
				/>
			</div>
			<div className={viewToggleStyles.viewToggle} role="group" aria-label={t('photos.size.label')}>
				<IconButton
					label={t('photos.size.smaller')}
					icon={ZoomOut}
					isDisabled={smaller === undefined}
					onClick={showSmaller}
				/>
				<IconButton
					label={t('photos.size.larger')}
					icon={ZoomIn}
					isDisabled={larger === undefined}
					onClick={showLarger}
				/>
			</div>
		</>
	);
}
