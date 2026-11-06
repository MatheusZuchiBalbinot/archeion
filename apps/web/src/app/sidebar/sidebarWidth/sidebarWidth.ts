import { KEY } from '@/constants/archeion';

// The sidebar's width in CSS pixels: narrow enough to leave the page room, wide enough for the
// labels and a few levels of folders.
export const SIDEBAR_MIN_WIDTH = 208;
export const SIDEBAR_DEFAULT_WIDTH = 264;
export const SIDEBAR_MAX_WIDTH = 416;
// An arrow moves it a little; with Shift, a lot.
const KEY_STEP = 16;
const LARGE_KEY_STEP = 64;

/**
 * Keeps a width between the narrowest and the widest the sidebar may be, in whole pixels.
 */
export function clampSidebarWidth(width: number): number {
	return Math.round(Math.min(SIDEBAR_MAX_WIDTH, Math.max(SIDEBAR_MIN_WIDTH, width)));
}

/**
 * The width a key gives the sidebar from `width`, as a window splitter does: the arrows step it,
 * Home and End take it to the narrowest and the widest. Null for a key it does not answer.
 */
export function widthAfterKey(width: number, key: string, isLargeStep: boolean): number | null {
	const step = isLargeStep ? LARGE_KEY_STEP : KEY_STEP;

	switch (key) {
		case KEY.arrowLeft:
			return clampSidebarWidth(width - step);
		case KEY.arrowRight:
			return clampSidebarWidth(width + step);
		case KEY.home:
			return SIDEBAR_MIN_WIDTH;
		case KEY.end:
			return SIDEBAR_MAX_WIDTH;
		default:
			return null;
	}
}

/**
 * The width kept in the browser, or the default when there is none or it is not a number: what is
 * stored is the person's to edit.
 */
export function parseStoredWidth(stored: string | null): number {
	const width = stored === null ? Number.NaN : Number(stored);

	return Number.isFinite(width) ? clampSidebarWidth(width) : SIDEBAR_DEFAULT_WIDTH;
}
