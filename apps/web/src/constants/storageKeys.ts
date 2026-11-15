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
	sidebarWidth: 'archeion.sidebarWidth',
	navCollapsed: 'archeion.navCollapsed',
	// The one exception, in sessionStorage: the editor's unsaved text when the session ends, given
	// back once, in the same tab, when the file opens in the editor again.
	textDraft: 'archeion.textDraft',
} as const;
