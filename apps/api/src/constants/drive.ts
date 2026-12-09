// Where a search looks is the shared SEARCH_SCOPE.

export const ALBUM_ACCESS = { counted: 'counted', inactive: 'inactive', quiet: 'quiet' } as const;

export const ACTIVITY_SCOPE = { all: 'all', folder: 'folder', item: 'item' } as const;

export const TYPED_VIEW = { starred: 'starred', recent: 'recent', shared: 'shared' } as const;

export const TRASH_SCOPE = { all: 'all', batches: 'batches' } as const;

export const UPLOAD_OUTCOME = { created: 'created', updated: 'updated' } as const;

export const UPLOAD_SOURCE = { owner: 'owner', uploadLink: 'uploadLink' } as const;
