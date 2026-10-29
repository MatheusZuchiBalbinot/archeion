// Only per-browser preferences live in web storage: never tokens or anything sensitive.
export const STORAGE_KEYS = {
	language: 'archeion.language',
	viewMode: 'archeion.viewMode',
} as const;
