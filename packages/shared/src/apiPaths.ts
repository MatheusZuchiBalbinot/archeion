// Fastify route patterns; clients fill the `:params` with `fillPath`.
export const API_PATHS = {
	health: '/api/health',
	clientErrors: '/api/client-errors',
	signUp: '/api/auth/sign-up',
	signIn: '/api/auth/sign-in',
	signOut: '/api/auth/logout',
	// What the links of the account emails open: confirming the address of a new account, choosing a
	// new password (asked for at the first path), and moving the account to a new address.
	emailVerification: '/api/auth/email-verification',
	passwordResetRequest: '/api/auth/password-reset',
	passwordReset: '/api/auth/password-reset/confirm',
	emailChangeConfirm: '/api/auth/email-change/confirm',
	// The password typed again, for an action that needs a recent sign-in.
	reauthenticate: '/api/auth/reauthenticate',
	signOutEverywhere: '/api/auth/logout-all',
	// Whether this server offers the shared demonstration (GET), and opening it (POST).
	demo: '/api/auth/demo',
	me: '/api/me',
	meUsage: '/api/me/usage',
	mePassword: '/api/me/password',
	meEmail: '/api/me/email',
	meSessions: '/api/me/sessions',
	meOtherSessions: '/api/me/sessions/others',
	meSession: '/api/me/sessions/:sessionId',
	meSecurityEvents: '/api/me/security-events',
	meSamples: '/api/me/samples',
	folders: '/api/folders',
	folderChildren: '/api/folders/:folderId/children',
	folderCollection: '/api/folders/:folderId/collection',
	folderPath: '/api/folders/:folderId/path',
	folderRewind: '/api/folders/:folderId/rewind',
	rewindJob: '/api/rewind-jobs/:jobId',
	node: '/api/nodes/:nodeId',
	nodesMove: '/api/nodes/move',
	nodesTrash: '/api/nodes/trash',
	nodesStar: '/api/nodes/star',
	nodeTrash: '/api/nodes/:nodeId/trash',
	nodeStar: '/api/nodes/:nodeId/star',
	nodeCopy: '/api/nodes/:nodeId/copy',
	copyJob: '/api/copy-jobs/:jobId',
	nodeActivity: '/api/nodes/:nodeId/activity',
	nodeDetails: '/api/nodes/:nodeId/details',
	nodeSummary: '/api/nodes/:nodeId/summary',
	nodeNotes: '/api/nodes/:nodeId/notes',
	note: '/api/notes/:noteId',
	folderColor: '/api/folders/:folderId/color',
	starred: '/api/starred',
	// How many items of each kind a view holds, for the counts on its filter.
	starredTypes: '/api/starred/types',
	recent: '/api/recent',
	recentTypes: '/api/recent/types',
	shared: '/api/shared',
	sharedTypes: '/api/shared/types',
	sharedSummary: '/api/shared/summary',
	search: '/api/search',
	searchContent: '/api/search/content',
	searchSimilar: '/api/search/similar',
	trash: '/api/trash',
	trashTypes: '/api/trash/types',
	trashRestore: '/api/trash/restore',
	trashEmpty: '/api/trash/empty',
	trashFileDownload: '/api/trash/files/:fileId/download',
	trashDelete: '/api/trash/delete',
	uploads: '/api/uploads',
	upload: '/api/uploads/:uploadId',
	uploadComplete: '/api/uploads/:uploadId/complete',
	fileDownload: '/api/files/:fileId/download',
	// The link an image is drawn from (a thumbnail, the viewer), under a limit of its own.
	fileImage: '/api/files/:fileId/image',
	fileAccess: '/api/files/:fileId/access',
	fileFields: '/api/files/:fileId/fields',
	fileShareLinks: '/api/files/:fileId/share-links',
	fileVersions: '/api/files/:fileId/versions',
	// A new content for a file, sent as any upload is but aimed at the file by its id.
	fileUploads: '/api/files/:fileId/uploads',
	fileVersion: '/api/files/:fileId/versions/:versionId',
	fileVersionDownload: '/api/files/:fileId/versions/:versionId/download',
	fileVersionRestore: '/api/files/:fileId/versions/:versionId/restore',
	// What the indexer read of a version and of the current content, for a Word or PDF comparison.
	fileVersionTexts: '/api/files/:fileId/versions/:versionId/texts',
	shareLinkRevoke: '/api/share-links/:linkId/revoke',
	shareLinkExtend: '/api/share-links/:linkId/extend',
	activeLinks: '/api/links',
	folderUploadLinks: '/api/folders/:folderId/upload-links',
	uploadLinkRevoke: '/api/upload-links/:linkId/revoke',
	publicUploadLink: '/api/public/upload-links/:token',
	publicUploadLinkUnlock: '/api/public/upload-links/:token/unlock',
	publicUploadLinkUploads: '/api/public/upload-links/:token/uploads',
	publicUploadLinkUpload: '/api/public/upload-links/:token/uploads/:uploadId',
	publicUploadLinkComplete: '/api/public/upload-links/:token/uploads/:uploadId/complete',
	publicShare: '/api/public/shares/:token',
	publicShareAccess: '/api/public/shares/:token/access',
	publicShareUnlock: '/api/public/shares/:token/unlock',
	storageInsights: '/api/me/storage',
	activity: '/api/activity',
	// Server-sent events: what changes in the drive, as it happens.
	driveEvents: '/api/events',
	documents: '/api/documents',
	documentsPending: '/api/documents/pending',
	documentsSummary: '/api/documents/summary',
	documentsRead: '/api/documents/read',
	photos: '/api/photos',
	assistantMessages: '/api/assistant/messages',
	assistantConversation: '/api/assistant/conversation',
	collections: '/api/collections',
	collection: '/api/collections/:collectionId',
	collectionItems: '/api/collections/:collectionId/items',
	collectionItem: '/api/collections/:collectionId/items/:nodeId',
	collectionItemMove: '/api/collections/:collectionId/items/:nodeId/move',
	collectionCover: '/api/collections/:collectionId/cover',
	collectionAlbumLinks: '/api/collections/:collectionId/album-links',
	albumLinkRevoke: '/api/album-links/:linkId/revoke',
	publicAlbum: '/api/public/albums/:token',
	publicAlbumAccess: '/api/public/albums/:token/access',
	folderFolderLinks: '/api/folders/:folderId/folder-links',
	folderLinkRevoke: '/api/folder-links/:linkId/revoke',
	publicFolderLink: '/api/public/folders/:token',
	publicFolderLinkBrowse: '/api/public/folders/:token/browse',
	publicFolderLinkDownload: '/api/public/folders/:token/download',
	rules: '/api/rules',
	rule: '/api/rules/:ruleId',
	ruleMatches: '/api/rules/matches',
	ruleMove: '/api/rules/:ruleId/move',
	ruleApply: '/api/rules/:ruleId/apply',
} as const;

const PATH_PARAM = /:([A-Za-z]+)/g;

// The `:params` a route pattern names, so a missing or misspelled one fails to compile.
export type PathParams<TPattern extends string> = TPattern extends `${string}:${infer Name}/${infer Rest}`
	? Name | PathParams<`/${Rest}`>
	: TPattern extends `${string}:${infer Name}`
		? Name
		: never;

/**
 * Replaces each `:param` of a route pattern with its URL-encoded value.
 */
export function fillPath<TPattern extends string>(pattern: TPattern, params: Readonly<Record<PathParams<TPattern>, string>>): string {
	return pattern.replace(PATH_PARAM, buildParamReplacer(params));
}

function buildParamReplacer(params: Readonly<Record<string, string>>): (match: string, name: string) => string {
	return function replaceParam(_match: string, name: string): string {
		const value: string | undefined = params[name];

		if (value === undefined) {
			throw new Error(`Missing path parameter: ${name}`);
		}

		return encodeURIComponent(value);
	};
}
