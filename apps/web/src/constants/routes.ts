import {
	fillPath,
	NODE_KIND,
	RETURN_TO_PARAM,
	SEARCH_SCOPE,
	WEB_ROUTES,
	type ActivityKind,
	type NodeDto,
} from '@archeion/shared';

// The account emails link to the sign-in pages, so those come from the shared package. A link to a folder comes from
// `folderRoute`.
export const ROUTES = {
	home: WEB_ROUTES.home,
	signIn: WEB_ROUTES.signIn,
	signUp: WEB_ROUTES.signUp,
	verifyEmail: WEB_ROUTES.verifyEmail,
	forgotPassword: WEB_ROUTES.forgotPassword,
	resetPassword: WEB_ROUTES.resetPassword,
	confirmEmail: WEB_ROUTES.confirmEmail,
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
	uploadLink: '/u/:token',
	// An album: a collection shared by link.
	album: '/a/:token',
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

// Comes back to `returnTo` once the password is typed.
export function confirmPasswordRoute(returnTo: string): string {
	return `${ROUTES.confirmPassword}?${new URLSearchParams({ [RETURN_TO_PARAM]: returnTo }).toString()}`;
}

export function signInRoute(returnTo: string): string {
	return `${ROUTES.signIn}?${new URLSearchParams({ [RETURN_TO_PARAM]: returnTo }).toString()}`;
}

export function sharedFileRoute(token: string): string {
	return fillPath(ROUTES.sharedFile, { token });
}

// A search has its own address.
export const SEARCH_PARAM = 'q';
export const SEARCH_TYPE_PARAM = 'type';
export const SEARCH_MODIFIED_PARAM = 'modified';
export const SEARCH_SIZE_PARAM = 'size';
// Where a search looks, and the folder of a search in one (with everything under it).
export const SEARCH_SCOPE_PARAM = 'scope';
export const SEARCH_FOLDER_PARAM = 'in';
export const FOLDER_FILTER_TEXT_PARAM = 'filter';
export const FOLDER_FILTER_TYPE_PARAM = 'type';
// The kind of item the views across folders (favorites, recent, shared) and the trash are narrowed to.
export const VIEW_TYPE_PARAM = 'type';
export const ACTIVITY_KIND_PARAM = 'kind';
// So Back and a reload keep them.
export const DOCUMENT_KIND_PARAM = 'kind';
export const DOCUMENT_MONTH_PARAM = 'month';
export const DOCUMENT_MIN_AMOUNT_PARAM = 'min';
export const DOCUMENT_SORT_PARAM = 'sort';
export const DOCUMENT_COUNTERPARTY_PARAM = 'from';
export const DOCUMENT_DUE_SOON_PARAM = 'due';
export const DOCUMENT_DUE_SOON_VALUE = 'soon';
export const TRASH_FILTER_PARAM = 'filter';
export const TRASH_SORT_PARAM = 'sort';
// So Back closes it and a reload opens it again; with the edit param it opens straight in the editor (a text file just
// created).
export const PREVIEW_PARAM = 'preview';
export const PREVIEW_EDIT_PARAM = 'edit';
// The activity of a folder with everything under it, or of one item.
export const ACTIVITY_FOLDER_PARAM = 'folder';
export const ACTIVITY_ITEM_PARAM = 'item';

export function searchRoute(text: string, folderId: string | null): string {
	const params = new URLSearchParams({ [SEARCH_PARAM]: text });

	if (folderId !== null) {
		params.set(SEARCH_SCOPE_PARAM, SEARCH_SCOPE.folder);
		params.set(SEARCH_FOLDER_PARAM, folderId);
	}

	return `${ROUTES.search}?${params.toString()}`;
}

export function activityRoute(kind: ActivityKind): string {
	return `${ROUTES.activity}?${new URLSearchParams({ [ACTIVITY_KIND_PARAM]: kind }).toString()}`;
}

// A folder with everything under it, a file alone. The root's is the whole drive's.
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

export function folderPreviewRoute(folderId: string, fileId: string, isEditing: boolean): string {
	const params = new URLSearchParams({ [PREVIEW_PARAM]: fileId });

	if (isEditing) {
		params.set(PREVIEW_EDIT_PARAM, '1');
	}

	return `${folderRoute(folderId)}?${params.toString()}`;
}
