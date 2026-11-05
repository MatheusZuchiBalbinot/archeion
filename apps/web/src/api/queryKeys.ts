import type { ActivityKind } from '@archeion/shared';

import type { ChildrenFilter } from '@/domain/folders/childrenFilter';
import type { ChildrenOrder } from '@/domain/folders/childrenOrder';

import type { DocumentFilters } from './documentsApi';

export type SearchKeyFilters = {
	readonly type: string | null;
	readonly modified: string | null;
	readonly size: string | null;
};

// Every TanStack Query key in one place; `folders` prefixes all folder queries so a change can
// invalidate them together.
export const QUERY_KEYS = {
	health: ['health'],
	me: ['me'],
	sessions: ['me', 'sessions'],
	securityEvents: ['me', 'securityEvents'],
	folders: ['folders'],
	trash: ['trash'],
	trashList: (text: string | null) => ['trash', text] as const,
	// Under `folders`: whatever changes the drive refreshes it as well.
	usage: ['folders', 'usage'],
	// The views across folders are under `folders` too, for the same reason.
	starred: ['folders', 'starred'],
	recent: (limit: number) => ['folders', 'recent', limit] as const,
	shared: ['folders', 'shared'],
	// Under the shared list, so whatever refreshes the list refreshes its summary too.
	sharedSummary: ['folders', 'shared', 'summary'],
	storage: ['folders', 'storage'],
	driveActivity: (kind: ActivityKind | null) => ['folders', 'driveActivity', kind ?? 'all'] as const,
	photos: ['folders', 'photos'],
	// Under `folders`: an upload or a trashed file changes what the notifications point at.
	notifications: ['folders', 'notifications'],
	// Under `folders`: a trashed or restored item changes what a collection counts and lists.
	collections: ['folders', 'collections'],
	// Under `folders`: a new version leaves a file's fields stale, a trashed file leaves the list.
	fileFields: (fileId: string) => ['folders', 'fileFields', fileId] as const,
	// Under the documents, so reading them refreshes the count too.
	documentsPending: ['folders', 'documents', 'pending'],
	documents: (filters: DocumentFilters) => ['folders', 'documents', filters.sort, filters.kind, filters.month, filters.minAmountCents] as const,
	collectionItems: (collectionId: string) => ['folders', 'collections', collectionId, 'items'] as const,
	// Under `folders`: a folder sent to the trash takes its rules off the list.
	rules: ['folders', 'rules'],
	activity: (nodeId: string) => ['folders', 'activity', nodeId] as const,
	// Under `folders`: what a folder holds changes with every upload, move or trash.
	nodeDetails: (nodeId: string) => ['folders', 'nodeDetails', nodeId] as const,
	nodeNotes: (nodeId: string) => ['folders', 'nodeNotes', nodeId] as const,
	keptSummary: (nodeId: string, language: string) => ['folders', 'keptSummary', nodeId, language] as const,
	versions: (fileId: string) => ['folders', 'versions', fileId] as const,
	search: (text: string, filters: SearchKeyFilters) => ['folders', 'search', text, filters.type, filters.modified, filters.size] as const,
	contentSearch: (text: string) => ['folders', 'contentSearch', text] as const,
	similarNames: (text: string) => ['folders', 'similarNames', text] as const,
	folderChildren: (folderId: string, order: ChildrenOrder, filter: ChildrenFilter) =>
		['folders', folderId, 'children', order.field, order.direction, filter.text, filter.type] as const,
	folderPath: (folderId: string) => ['folders', folderId, 'path'] as const,
	rewindPlan: (folderId: string, at: string | null) => ['folders', folderId, 'rewind', at] as const,
	shareLinks: (fileId: string) => ['shareLinks', fileId] as const,
	uploadLinks: (folderId: string) => ['uploadLinks', folderId] as const,
	publicUploadLink: (token: string) => ['publicUploadLink', token] as const,
	publicShare: (token: string) => ['publicShare', token] as const,
	albumLinks: (collectionId: string) => ['albumLinks', collectionId] as const,
	publicAlbum: (token: string) => ['publicAlbum', token] as const,
	// The password never goes in a key: each try is counted instead.
	publicAlbumOpening: (token: string, attempt: number) => ['publicAlbum', token, 'open', attempt] as const,
	// Outside `folders`: a change to the drive must not ask for every image's link again.
	thumbnail: (fileId: string, updatedAt: string) => ['thumbnail', fileId, updatedAt] as const,
	// A file's content for the preview, per version or per shared access (`PreviewSource.cacheKey`).
	fileContent: (cacheKey: string, form: 'url' | 'text' | 'bytes') => ['fileContent', cacheKey, form] as const,
} as const;
