import { useState } from 'react';

import { STORAGE_KEYS } from '@/constants/storageKeys';
import { readPreference, writePreference } from '@/lib/preferenceStorage';

import { toPhotoGrouping, toPhotoLayout, toPhotoSize, type PhotoGrouping, type PhotoLayout, type PhotoSize } from '../photoView/photoView';

export type PhotoView = {
	readonly grouping: PhotoGrouping;
	readonly layout: PhotoLayout;
	readonly size: PhotoSize;
	readonly setGrouping: (grouping: PhotoGrouping) => void;
	readonly setLayout: (layout: PhotoLayout) => void;
	readonly setSize: (size: PhotoSize) => void;
};

/**
 * How the photos page shows the photos, as the person last left it in this browser.
 */
export function usePhotoView(): PhotoView {
	const [grouping, setGroupingState] = useState(() => toPhotoGrouping(readPreference(STORAGE_KEYS.photoGrouping)));
	const [layout, setLayoutState] = useState(() => toPhotoLayout(readPreference(STORAGE_KEYS.photoLayout)));
	const [size, setSizeState] = useState(() => toPhotoSize(readPreference(STORAGE_KEYS.photoSize)));

	function setGrouping(next: PhotoGrouping): void {
		setGroupingState(next);
		writePreference(STORAGE_KEYS.photoGrouping, next);
	}

	function setLayout(next: PhotoLayout): void {
		setLayoutState(next);
		writePreference(STORAGE_KEYS.photoLayout, next);
	}

	function setSize(next: PhotoSize): void {
		setSizeState(next);
		writePreference(STORAGE_KEYS.photoSize, next);
	}

	return { grouping, layout, size, setGrouping, setLayout, setSize };
}
