import type { ComponentType } from 'react';
import type { RouteObject } from 'react-router';

import NotFoundPage from '@/components/ui/feedback/NotFoundPage';
import { ROUTES } from '@/constants/archeion';
import FolderPage from '@/features/drive/folder/folderPage/FolderPage';
import RequireSession from '@/features/session/RequireSession';

import AppErrorPage from './appErrorPage/AppErrorPage';
import AppLayout from './appLayout/AppLayout';

type PageModule = { readonly default: ComponentType };

type LazyPage = { readonly lazy: () => Promise<{ Component: ComponentType }> };

// Shared by the browser router and the memory router of the tests. The folder, where people land,
// comes with the app; every other page is fetched when first opened.
export const ROUTE_TREE: RouteObject[] = [
	{
		Component: AppLayout,
		// Last resort, for a failure of the layout itself: the page alone.
		ErrorBoundary: AppErrorPage,
		children: [
			{ path: ROUTES.signIn, ...lazyPage(() => import('@/features/session/signInPage/SignInPage')) },
			// Public: whoever has the link may open it, signed in or not.
			{ path: ROUTES.sharedFile, ...lazyPage(() => import('@/features/links/public/sharedFilePage/SharedFilePage')) },
			{ path: ROUTES.uploadLink, ...lazyPage(() => import('@/features/links/public/uploadLinkPage/UploadLinkPage')) },
			{ path: ROUTES.album, ...lazyPage(() => import('@/features/links/public/albumPage/AlbumPage')) },
			{
				Component: RequireSession,
				// A page that fails shows the error in its place, the sidebar still there to go elsewhere.
				ErrorBoundary: AppErrorPage,
				children: [
					{ index: true, Component: FolderPage },
					{ path: ROUTES.folder, Component: FolderPage },
					{ path: ROUTES.trash, ...lazyPage(() => import('@/features/trash/trashPage/TrashPage')) },
					{ path: ROUTES.recent, ...lazyPage(() => import('@/features/drive/views/RecentPage')) },
					{ path: ROUTES.starred, ...lazyPage(() => import('@/features/drive/views/starredPage/StarredPage')) },
					{ path: ROUTES.shared, ...lazyPage(() => import('@/features/drive/views/sharedPage/SharedPage')) },
					{ path: ROUTES.search, ...lazyPage(() => import('@/features/drive/search/searchPage/SearchPage')) },
					{ path: ROUTES.storage, ...lazyPage(() => import('@/features/storage/storagePage/StoragePage')) },
					{ path: ROUTES.activity, ...lazyPage(() => import('@/features/activity/activityPage/ActivityPage')) },
					{ path: ROUTES.photos, ...lazyPage(() => import('@/features/photos/photosPage/PhotosPage')) },
					{ path: ROUTES.assistant, ...lazyPage(() => import('@/features/assistant/assistantPage/AssistantPage')) },
					{ path: ROUTES.rules, ...lazyPage(() => import('@/features/rules/rulesPage/RulesPage')) },
					{ path: ROUTES.account, ...lazyPage(() => import('@/features/account/AccountPage')) },
					{ path: ROUTES.collection, ...lazyPage(() => import('@/features/collections/collectionPage/CollectionPage')) },
					{ path: ROUTES.documents, ...lazyPage(() => import('@/features/documents/documentsPage/DocumentsPage')) },
				],
			},
			{ path: '*', Component: NotFoundPage },
		],
	},
];

function lazyPage(load: () => Promise<PageModule>): LazyPage {
	return { lazy: async () => ({ Component: (await load()).default }) };
}
