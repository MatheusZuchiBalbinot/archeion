// Only per-browser preferences live in web storage: never tokens or anything sensitive.
export const STORAGE_KEYS = {
	language: 'archeion.language',
	viewMode: 'archeion.viewMode',
	order: 'archeion.order',
	groupBy: 'archeion.groupBy',
	detailsOpen: 'archeion.detailsOpen',
	photoGrouping: 'archeion.photoGrouping',
	photoLayout: 'archeion.photoLayout',
	photoSize: 'archeion.photoSize',
	shortcuts: 'archeion.shortcuts',
	theme: 'archeion.theme',
	density: 'archeion.density',
	sidebarWidth: 'archeion.sidebarWidth',
	navCollapsed: 'archeion.navCollapsed',
} as const;
