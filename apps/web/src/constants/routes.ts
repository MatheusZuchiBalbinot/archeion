import { fillPath, NODE_KIND, RETURN_TO_PARAM, SEARCH_SCOPE, WEB_ROUTES, type ActivityKind, type NodeDto } from '@archeion/shared';

// Route patterns of the router. The account emails link to the pages of signing in and of their
// links, so those come from the shared package; build links to a folder with `folderRoute`.
export const ROUTES = {
	home: WEB_ROUTES.home,
	signIn: WEB_ROUTES.signIn,
	signUp: WEB_ROUTES.signUp,
	verifyEmail: WEB_ROUTES.verifyEmail,
	forgotPassword: WEB_ROUTES.forgotPassword,
	resetPassword: WEB_ROUTES.resetPassword,
	confirmEmail: WEB_ROUTES.confirmEmail,
	// The password typed again before an action that cannot be undone.
	confirmPassword: WEB_ROUTES.confirmPassword,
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
	// The public page of a folder shared to look through and download from.
	folderLink: '/f/:token',
} as const;

export function uploadLinkRoute(token: string): string {
	return fillPath(ROUTES.uploadLink, { token });
}

export function folderLinkRoute(token: string): string {
	return fillPath(ROUTES.folderLink, { token });
}

export function albumRoute(token: string): string {
	return fillPath(ROUTES.album, { token });
}

// The page that asks for the password again, and comes back to `returnTo` once it is typed.
export function confirmPasswordRoute(returnTo: string): string {
	return `${ROUTES.confirmPassword}?${new URLSearchParams({ [RETURN_TO_PARAM]: returnTo }).toString()}`;
}

// The sign-in page, coming back to `returnTo` after signing in.
export function signInRoute(returnTo: string): string {
	return `${ROUTES.signIn}?${new URLSearchParams({ [RETURN_TO_PARAM]: returnTo }).toString()}`;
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
// Where a search looks, and the folder of a search in one (with everything under it).
export const SEARCH_SCOPE_PARAM = 'scope';
export const SEARCH_FOLDER_PARAM = 'in';
// The filters of a folder listing, beside the folder.
export const FOLDER_FILTER_TEXT_PARAM = 'filter';
export const FOLDER_FILTER_TYPE_PARAM = 'type';
// The kind of item the views across folders (favorites, recent, shared) and the trash are narrowed to.
export const VIEW_TYPE_PARAM = 'type';
export const ACTIVITY_KIND_PARAM = 'kind';
// The filters of the documents and of the trash, so Back and a reload keep them.
export const DOCUMENT_KIND_PARAM = 'kind';
export const DOCUMENT_MONTH_PARAM = 'month';
export const DOCUMENT_MIN_AMOUNT_PARAM = 'min';
export const DOCUMENT_SORT_PARAM = 'sort';
export const DOCUMENT_COUNTERPARTY_PARAM = 'from';
export const DOCUMENT_DUE_SOON_PARAM = 'due';
export const DOCUMENT_DUE_SOON_VALUE = 'soon';
export const TRASH_FILTER_PARAM = 'filter';
export const TRASH_SORT_PARAM = 'sort';
// The file open in the preview over a list, so Back closes it and a reload opens it again; with the
// edit param, it opens straight in the editor (a text file just created).
export const PREVIEW_PARAM = 'preview';
export const PREVIEW_EDIT_PARAM = 'edit';
// The activity of a folder with everything under it, or of one item.
export const ACTIVITY_FOLDER_PARAM = 'folder';
export const ACTIVITY_ITEM_PARAM = 'item';

// A search everywhere, or inside a folder (with everything under it) when one is given.
export function searchRoute(text: string, folderId: string | null): string {
	const params = new URLSearchParams({ [SEARCH_PARAM]: text });

	if (folderId !== null) {
		params.set(SEARCH_SCOPE_PARAM, SEARCH_SCOPE.folder);
		params.set(SEARCH_FOLDER_PARAM, folderId);
	}

	return `${ROUTES.search}?${params.toString()}`;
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

// A folder with one of its files open in the preview, optionally in the editor.
export function folderPreviewRoute(folderId: string, fileId: string, isEditing: boolean): string {
	const params = new URLSearchParams({ [PREVIEW_PARAM]: fileId });

	if (isEditing) {
		params.set(PREVIEW_EDIT_PARAM, '1');
	}

	return `${folderRoute(folderId)}?${params.toString()}`;
}
