import type {
	ActivityFilter,
	CollectionId,
	FileVersionId,
	ItemType,
	NodeId,
	RuleFileType,
	SearchType,
	SizeRange,
	TrashSort,
} from '@archeion/shared';

import type { ActivityScope } from '@/domain/activity/activityScope';
import type { DocumentFilters } from '@/domain/documents/documentFilters';
import type { ChildrenFilter } from '@/domain/folders/childrenFilter';
import type { ChildrenOrder } from '@/domain/folders/childrenOrder';

export type SearchKeyFilters = {
	readonly type: SearchType | null;
	// The period picked ("week"), not its date: the key stays the same while the page is open.
	readonly modified: string | null;
	readonly size: SizeRange | null;
	// Where it looks, written as the address does ("folder:<id>"), or null for everywhere.
	readonly place: string | null;
};

// `folders` prefixes all folder queries so a change can invalidate them together. The reads of the whole drive (a scan
// of every file on the server) live under `driveWide` instead: only what moves what they count (trash, restore, move, a
// copy that ended) refreshes them, and time does the rest (`DRIVE_WIDE_STALE_MS`).
export const QUERY_KEYS = {
	me: ['me'],
	// Asked before any session: whether the server offers the shared demonstration.
	demo: ['demo'],
	sessions: ['me', 'sessions'],
	securityEvents: ['me', 'securityEvents'],
	folders: ['folders'],
	driveWide: ['driveWide'],
	trash: ['trash'],
	trashList: (text: string | null, sort: TrashSort, type: ItemType | null) => ['trash', text, sort, type] as const,
	// The last part never is an order, so it never meets a listing's key.
	trashTypes: (text: string | null) => ['trash', text, 'types'] as const,
	// Under `folders`: whatever changes the drive refreshes it as well.
	usage: ['folders', 'usage'],
	// Under `folders` too, for the same reason.
	starred: (type: ItemType | null) => ['folders', 'starred', type] as const,
	// The first recent files, for the quick access of the root: apart from the page's own list.
	recent: (limit: number) => ['folders', 'recent', limit] as const,
	recentList: (type: ItemType | null) => ['folders', 'recent', 'list', type] as const,
	shared: ['folders', 'shared'],
	sharedList: (type: ItemType | null) => ['folders', 'shared', 'list', type] as const,
	// Under each view's own key: what refreshes the view refreshes its counts too.
	viewTypes: (view: 'starred' | 'recent' | 'shared') => ['folders', view, 'types'] as const,
	// Under the shared list, so whatever refreshes the list refreshes its summary too.
	sharedSummary: ['folders', 'shared', 'summary'],
	// Under the shared list too: a link made or revoked in any dialog refreshes it.
	activeLinks: ['folders', 'shared', 'links'],
	storage: ['driveWide', 'storage'],
	driveActivity: (kind: ActivityFilter | null, scope: ActivityScope | null) =>
		['folders', 'driveActivity', kind ?? 'all', scope] as const,
	photos: ['folders', 'photos'],
	// Under `folders`: a trashed or restored item changes what a collection counts and lists.
	collections: ['folders', 'collections'],
	// Under `folders`: a new version leaves a file's fields stale, a trashed file leaves the list.
	fileFields: (fileId: NodeId) => ['folders', 'fileFields', fileId] as const,
	// Under the documents, so reading them refreshes the count too.
	documentsPending: ['folders', 'documents', 'pending'],
	documents: (filters: DocumentFilters) =>
		[
			'folders',
			'documents',
			filters.sort,
			filters.kind,
			filters.month,
			filters.minAmountCents,
			filters.counterparty,
			filters.dueWithinDays,
		] as const,
	// Under the documents: the same changes refresh the list and its totals.
	documentSummary: (filters: DocumentFilters) =>
		[
			'folders',
			'documents',
			'summary',
			filters.kind,
			filters.month,
			filters.minAmountCents,
			filters.counterparty,
			filters.dueWithinDays,
		] as const,
	collectionItems: (collectionId: CollectionId) => ['folders', 'collections', collectionId, 'items'] as const,
	// Under `folders`: a folder sent to the trash takes its rules off the list.
	rules: ['folders', 'rules'],
	// Under the rules: an upload or a move changes what a rule would move now.
	ruleMatches: (nameContains: string, fileType: RuleFileType | null) =>
		['folders', 'rules', 'matches', nameContains, fileType] as const,
	activity: (nodeId: NodeId) => ['folders', 'activity', nodeId] as const,
	// What a folder holds, over everything under it: a read of the whole drive.
	nodeDetails: (nodeId: NodeId) => ['driveWide', 'nodeDetails', nodeId] as const,
	nodeNotes: (nodeId: NodeId) => ['folders', 'nodeNotes', nodeId] as const,
	keptSummary: (nodeId: NodeId, language: string) => ['folders', 'keptSummary', nodeId, language] as const,
	versions: (fileId: NodeId) => ['folders', 'versions', fileId] as const,
	// Under the versions: a new content, or the indexer reading it, changes the current side.
	versionTexts: (fileId: NodeId, versionId: FileVersionId) =>
		['folders', 'versions', fileId, versionId, 'texts'] as const,
	search: (text: string, filters: SearchKeyFilters) =>
		['folders', 'search', text, filters.type, filters.modified, filters.size, filters.place] as const,
	contentSearch: (text: string, filters: SearchKeyFilters) =>
		['folders', 'contentSearch', text, filters.type, filters.modified, filters.size, filters.place] as const,
	similarNames: (text: string) => ['folders', 'similarNames', text] as const,
	// Every order and filter of one folder's listing: what a copy arriving there refreshes.
	folderListings: (folderId: NodeId) => ['folders', folderId, 'children'] as const,
	folderChildren: (folderId: NodeId, order: ChildrenOrder, filter: ChildrenFilter) =>
		['folders', folderId, 'children', order.field, order.direction, filter.text, filter.type] as const,
	folderPath: (folderId: NodeId) => ['folders', folderId, 'path'] as const,
	rewindPlan: (folderId: NodeId, at: string | null) => ['folders', folderId, 'rewind', at] as const,
	shareLinks: (fileId: NodeId) => ['shareLinks', fileId] as const,
	uploadLinks: (folderId: NodeId) => ['uploadLinks', folderId] as const,
	publicUploadLink: (token: string) => ['publicUploadLink', token] as const,
	publicShare: (token: string) => ['publicShare', token] as const,
	albumLinks: (collectionId: CollectionId) => ['albumLinks', collectionId] as const,
	publicAlbum: (token: string) => ['publicAlbum', token] as const,
	folderLinks: (folderId: NodeId) => ['folderLinks', folderId] as const,
	publicFolderLink: (token: string) => ['publicFolderLink', token] as const,
	// The password never goes in a key: the page holds the one it was unlocked with.
	publicFolderBrowse: (token: string, folderId: NodeId | null) =>
		['publicFolderLink', token, 'browse', folderId] as const,
	// The password never goes in a key: each try is counted instead.
	publicAlbumOpening: (token: string, attempt: number) => ['publicAlbum', token, 'open', attempt] as const,
	// Outside `folders`: a change to the drive must not ask for every image's link again.
	thumbnail: (fileId: NodeId, updatedAt: string) => ['thumbnail', fileId, updatedAt] as const,
	// A file's content for the preview, per version or per shared access (`PreviewSource.cacheKey`).
	fileContent: (cacheKey: string, form: 'url' | 'text' | 'bytes') => ['fileContent', cacheKey, form] as const,
} as const;
