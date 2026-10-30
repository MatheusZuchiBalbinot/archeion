import type { ChildrenOrder } from '@/domain/childrenOrder';

// Every TanStack Query key in one place; `folders` prefixes all folder queries so a change can
// invalidate them together.
export const QUERY_KEYS = {
	health: ['health'],
	me: ['me'],
	folders: ['folders'],
	trash: ['trash'],
	// Under `folders`: whatever changes the drive refreshes it as well.
	usage: ['folders', 'usage'],
	// The views across folders are under `folders` too, for the same reason.
	starred: ['folders', 'starred'],
	recent: (limit: number) => ['folders', 'recent', limit] as const,
	shared: ['folders', 'shared'],
	activity: (nodeId: string) => ['folders', 'activity', nodeId] as const,
	search: (text: string, type: string | null, modified: string | null) => ['folders', 'search', text, type, modified] as const,
	folderChildren: (folderId: string, order: ChildrenOrder) => ['folders', folderId, 'children', order.field, order.direction] as const,
	folderPath: (folderId: string) => ['folders', folderId, 'path'] as const,
	shareLinks: (fileId: string) => ['shareLinks', fileId] as const,
	publicShare: (token: string) => ['publicShare', token] as const,
	// Outside `folders`: a change to the drive must not ask for every image's link again.
	thumbnail: (fileId: string, updatedAt: string) => ['thumbnail', fileId, updatedAt] as const,
	// A file's content for the preview, per version: a new upload changes `updatedAt`.
	fileContent: (fileId: string, updatedAt: string, form: 'text' | 'blob') => ['fileContent', fileId, updatedAt, form] as const,
} as const;
