export type PhotoGrouping = 'day' | 'month' | 'year';

// Square tiles cropped to a grid, or each photo whole in rows of one height.
export type PhotoLayout = 'square' | 'original';

export type PhotoSize = 'small' | 'medium' | 'large';

export const PHOTO_GROUPINGS: ReadonlyArray<PhotoGrouping> = ['day', 'month', 'year'];
export const PHOTO_LAYOUTS: ReadonlyArray<PhotoLayout> = ['square', 'original'];
export const PHOTO_SIZES: ReadonlyArray<PhotoSize> = ['small', 'medium', 'large'];

export const DEFAULT_PHOTO_GROUPING: PhotoGrouping = 'month';
export const DEFAULT_PHOTO_LAYOUT: PhotoLayout = 'square';
export const DEFAULT_PHOTO_SIZE: PhotoSize = 'medium';

// What storage gives back is the person's to edit: anything unknown means the default.
export function toPhotoGrouping(value: string | null): PhotoGrouping {
	return PHOTO_GROUPINGS.find((grouping) => grouping === value) ?? DEFAULT_PHOTO_GROUPING;
}

export function toPhotoLayout(value: string | null): PhotoLayout {
	return PHOTO_LAYOUTS.find((layout) => layout === value) ?? DEFAULT_PHOTO_LAYOUT;
}

export function toPhotoSize(value: string | null): PhotoSize {
	return PHOTO_SIZES.find((size) => size === value) ?? DEFAULT_PHOTO_SIZE;
}
