// Every TanStack Query key in one place; `folders` prefixes all folder queries so a change can
// invalidate them together.
export const QUERY_KEYS = {
	health: ['health'],
	me: ['me'],
	folders: ['folders'],
	trash: ['trash'],
	// Under `folders`: whatever changes the drive refreshes it as well.
	usage: ['folders', 'usage'],
	folderChildren: (folderId: string) => ['folders', folderId, 'children'] as const,
	folderPath: (folderId: string) => ['folders', folderId, 'path'] as const,
	shareLinks: (fileId: string) => ['shareLinks', fileId] as const,
	publicShare: (token: string) => ['publicShare', token] as const,
} as const;
