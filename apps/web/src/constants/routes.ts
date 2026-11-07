import { fillPath, NODE_KIND, WEB_ROUTES, type ActivityKind, type NodeDto } from '@archeion/shared';

// Route patterns of the router. The API redirects to `home` and `signIn`, so those two come from
// the shared package; build links to a folder with `folderRoute`.
export const ROUTES = {
	home: WEB_ROUTES.home,
	signIn: WEB_ROUTES.signIn,
	folder: '/folders/:folderId',
	trash: '/trash',
	recent: '/recent',
	starred: '/starred',
	shared: '/shared',
	search: '/search',
	storage: '/storage',
	account: '/account',
	activity: '/activity',
	photos: '/photos',
	assistant: '/assistant',
	rules: '/rules',
	collection: '/collections/:collectionId',
	documents: '/documents',
	sharedFile: WEB_ROUTES.sharedFile,
	// The public page of an upload link, where someone without an account sends files.
	uploadLink: '/u/:token',
	// The public page of an album: a collection shared by link.
	album: '/a/:token',
} as const;

export function uploadLinkRoute(token: string): string {
	return fillPath(ROUTES.uploadLink, { token });
}

export function albumRoute(token: string): string {
	return fillPath(ROUTES.album, { token });
}

// The public page a share link opens: what the person sends to someone else.
export function sharedFileRoute(token: string): string {
	return fillPath(ROUTES.sharedFile, { token });
}

// The search page reads the text from this query parameter, so a search has its own address.
export const SEARCH_PARAM = 'q';
// The filters of a search, beside its text.
export const SEARCH_TYPE_PARAM = 'type';
export const SEARCH_MODIFIED_PARAM = 'modified';
export const SEARCH_SIZE_PARAM = 'size';
// The filters of a folder listing, beside the folder.
export const FOLDER_FILTER_TEXT_PARAM = 'filter';
export const FOLDER_FILTER_TYPE_PARAM = 'type';
export const ACTIVITY_KIND_PARAM = 'kind';
// The activity of a folder with everything under it, or of one item.
export const ACTIVITY_FOLDER_PARAM = 'folder';
export const ACTIVITY_ITEM_PARAM = 'item';

export function searchRoute(text: string): string {
	return `${ROUTES.search}?${new URLSearchParams({ [SEARCH_PARAM]: text }).toString()}`;
}

// The activity page showing one kind of event, such as who opened the files.
export function activityRoute(kind: ActivityKind): string {
	return `${ROUTES.activity}?${new URLSearchParams({ [ACTIVITY_KIND_PARAM]: kind }).toString()}`;
}

// The activity of one item: a folder with everything under it, a file alone. The root's is the whole drive's.
export function auditRoute(node: Pick<NodeDto, 'id' | 'kind' | 'parentId'>): string {
	if (node.parentId === null) {
		return ROUTES.activity;
	}

	const param = node.kind === NODE_KIND.folder ? ACTIVITY_FOLDER_PARAM : ACTIVITY_ITEM_PARAM;

	return `${ROUTES.activity}?${new URLSearchParams({ [param]: node.id }).toString()}`;
}

export function collectionRoute(collectionId: string): string {
	return fillPath(ROUTES.collection, { collectionId });
}

export function folderRoute(folderId: string): string {
	return fillPath(ROUTES.folder, { folderId });
}
