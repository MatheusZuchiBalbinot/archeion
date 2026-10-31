// Only per-browser preferences live in web storage: never tokens or anything sensitive.
export const STORAGE_KEYS = {
	language: 'archeion.language',
	viewMode: 'archeion.viewMode',
	order: 'archeion.order',
	shortcuts: 'archeion.shortcuts',
	theme: 'archeion.theme',
	density: 'archeion.density',
} as const;
