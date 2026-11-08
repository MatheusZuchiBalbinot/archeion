// How a list or a page can be shown: the choices the person makes and the groupings they get.

export const GROUP_BY = { kind: 'kind', modified: 'modified', none: 'none' } as const;

export const MODIFIED_PERIOD = { month: 'month', week: 'week', year: 'year' } as const;

export const PHOTO_GROUPING = { day: 'day', month: 'month', year: 'year' } as const;

export const PHOTO_LAYOUT = { original: 'original', square: 'square' } as const;

export const ROW_KIND = { group: 'group', item: 'item' } as const;

export const THEME_CHOICE = { dark: 'dark', light: 'light', system: 'system' } as const;

export const TYPE_CHOICE = {
	any: 'any',
	archive: 'archive',
	document: 'document',
	image: 'image',
	presentation: 'presentation',
	spreadsheet: 'spreadsheet',
	video: 'video',
} as const;

export const VIEW_MODE = { grid: 'grid', list: 'list' } as const;

// What "to pay soon" covers in the documents: the next month.
export const DUE_SOON_DAYS = 30;
