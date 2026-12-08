import type { ComponentType } from 'react';
import { matchPath } from 'react-router';

import { ROUTES } from '@/constants/archeion';

export type PageModule = { readonly default: ComponentType };

type PageLoader = () => Promise<PageModule>;

// The pages loaded on demand, by route: the route tree loads one when it is opened, and a link to
// it can ask for it as soon as the pointer or the focus reaches the link.
export const PAGE_LOADERS = {
	[ROUTES.signIn]: () => import('@/features/auth/signInPage/SignInPage'),
	[ROUTES.signUp]: () => import('@/features/auth/signUpPage/SignUpPage'),
	[ROUTES.verifyEmail]: () => import('@/features/auth/verifyEmailPage/VerifyEmailPage'),
	[ROUTES.forgotPassword]: () => import('@/features/auth/forgotPasswordPage/ForgotPasswordPage'),
	[ROUTES.resetPassword]: () => import('@/features/auth/resetPasswordPage/ResetPasswordPage'),
	[ROUTES.confirmEmail]: () => import('@/features/auth/confirmEmailPage/ConfirmEmailPage'),
	[ROUTES.confirmPassword]: () => import('@/features/auth/confirmPasswordPage/ConfirmPasswordPage'),
	[ROUTES.sharedFile]: () => import('@/features/links/public/sharedFilePage/SharedFilePage'),
	[ROUTES.uploadLink]: () => import('@/features/links/public/uploadLinkPage/UploadLinkPage'),
	[ROUTES.album]: () => import('@/features/links/public/albumPage/AlbumPage'),
	[ROUTES.folderLink]: () => import('@/features/links/public/folderLinkPage/FolderLinkPage'),
	[ROUTES.home]: loadFolderPage,
	[ROUTES.folder]: loadFolderPage,
	[ROUTES.trash]: () => import('@/features/trash/trashPage/TrashPage'),
	[ROUTES.recent]: () => import('@/features/drive/views/RecentPage'),
	[ROUTES.starred]: () => import('@/features/drive/views/starredPage/StarredPage'),
	[ROUTES.shared]: () => import('@/features/drive/views/sharedPage/SharedPage'),
	[ROUTES.search]: () => import('@/features/drive/search/searchPage/SearchPage'),
	[ROUTES.storage]: () => import('@/features/storage/storagePage/StoragePage'),
	[ROUTES.activity]: () => import('@/features/activity/activityPage/ActivityPage'),
	[ROUTES.photos]: () => import('@/features/photos/photosPage/PhotosPage'),
	[ROUTES.assistant]: () => import('@/features/assistant/assistantPage/AssistantPage'),
	[ROUTES.rules]: () => import('@/features/rules/rulesPage/RulesPage'),
	[ROUTES.account]: () => import('@/features/account/AccountPage'),
	[ROUTES.collection]: () => import('@/features/collections/collectionPage/CollectionPage'),
	[ROUTES.documents]: () => import('@/features/documents/documentsPage/DocumentsPage'),
} as const satisfies Readonly<Record<string, PageLoader>>;

/**
 * Starts fetching the code of the page at `path`, if it is one loaded on demand: by the time the
 * click lands, the page is often there, and opening it waits only for its data.
 */
export function prefetchPage(path: string): void {
	const pathname = path.split(/[?#]/)[0] ?? path;
	const match = Object.entries(PAGE_LOADERS).find(([pattern]) => matchPath(pattern, pathname) !== null);

	// A preload that fails is tried again by the page's own load when it is opened.
	void match?.[1]().catch(() => undefined);
}

function loadFolderPage(): Promise<PageModule> {
	return import('@/features/drive/folder/folderPage/FolderPage');
}
