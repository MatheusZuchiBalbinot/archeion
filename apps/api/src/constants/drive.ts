// The drive's own vocabulary: where a search looks, what a trash operation covers, where an upload
// came from and how an album opening counts.

export const ALBUM_ACCESS = { counted: 'counted', inactive: 'inactive', quiet: 'quiet' } as const;

// Whose events the activity reads: every item, a folder's, or one item's.
export const ACTIVITY_SCOPE = { all: 'all', folder: 'folder', item: 'item' } as const;

export const SEARCH_SCOPE = { everywhere: 'everywhere', folder: 'folder', shared: 'shared', starred: 'starred' } as const;

export const TRASH_SCOPE = { all: 'all', batches: 'batches' } as const;

export const UPLOAD_OUTCOME = { created: 'created', updated: 'updated' } as const;

export const UPLOAD_SOURCE = { owner: 'owner', uploadLink: 'uploadLink' } as const;
