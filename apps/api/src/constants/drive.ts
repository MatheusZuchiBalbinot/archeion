// The drive's own vocabulary: what a trash operation covers, where an upload came from and how an
// album opening counts. Where a search looks is the shared SEARCH_SCOPE.

export const ALBUM_ACCESS = { counted: 'counted', inactive: 'inactive', quiet: 'quiet' } as const;

// Whose events the activity reads: every item, a folder's, or one item's.
export const ACTIVITY_SCOPE = { all: 'all', folder: 'folder', item: 'item' } as const;

// The views across folders that a kind of item narrows and counts.
export const TYPED_VIEW = { starred: 'starred', recent: 'recent', shared: 'shared' } as const;

export const TRASH_SCOPE = { all: 'all', batches: 'batches' } as const;

export const UPLOAD_OUTCOME = { created: 'created', updated: 'updated' } as const;

export const UPLOAD_SOURCE = { owner: 'owner', uploadLink: 'uploadLink' } as const;
