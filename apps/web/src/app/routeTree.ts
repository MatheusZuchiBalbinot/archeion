import type { ComponentType } from 'react';
import type { RouteObject } from 'react-router';

import AppLayout from '@/components/layout/AppLayout/AppLayout';
import RequireSession from '@/components/session/RequireSession/RequireSession';
import { ROUTES } from '@/constants/routes';
import AppErrorPage from '@/pages/error/AppErrorPage/AppErrorPage';
import FolderPage from '@/pages/folder/FolderPage/FolderPage';
import NotFoundPage from '@/pages/notFound/NotFoundPage/NotFoundPage';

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
			{ path: ROUTES.signIn, ...lazyPage(() => import('@/pages/signIn/SignInPage/SignInPage')) },
			// Public: whoever has the link may open it, signed in or not.
			{ path: ROUTES.sharedFile, ...lazyPage(() => import('@/pages/sharedFile/SharedFilePage/SharedFilePage')) },
			{ path: ROUTES.uploadLink, ...lazyPage(() => import('@/pages/uploadLink/UploadLinkPage/UploadLinkPage')) },
			{ path: ROUTES.album, ...lazyPage(() => import('@/pages/album/AlbumPage/AlbumPage')) },
			{
				Component: RequireSession,
				// A page that fails shows the error in its place, the sidebar still there to go elsewhere.
				ErrorBoundary: AppErrorPage,
				children: [
					{ index: true, Component: FolderPage },
					{ path: ROUTES.folder, Component: FolderPage },
					{ path: ROUTES.trash, ...lazyPage(() => import('@/pages/trash/TrashPage/TrashPage')) },
					{ path: ROUTES.recent, ...lazyPage(() => import('@/pages/recent/RecentPage/RecentPage')) },
					{ path: ROUTES.starred, ...lazyPage(() => import('@/pages/starred/StarredPage/StarredPage')) },
					{ path: ROUTES.shared, ...lazyPage(() => import('@/pages/shared/SharedPage/SharedPage')) },
					{ path: ROUTES.search, ...lazyPage(() => import('@/pages/search/SearchPage/SearchPage')) },
					{ path: ROUTES.storage, ...lazyPage(() => import('@/pages/storage/StoragePage/StoragePage')) },
					{ path: ROUTES.activity, ...lazyPage(() => import('@/pages/activity/ActivityPage/ActivityPage')) },
					{ path: ROUTES.photos, ...lazyPage(() => import('@/pages/photos/PhotosPage/PhotosPage')) },
					{ path: ROUTES.assistant, ...lazyPage(() => import('@/pages/assistant/AssistantPage/AssistantPage')) },
					{ path: ROUTES.rules, ...lazyPage(() => import('@/pages/rules/RulesPage/RulesPage')) },
					{ path: ROUTES.collection, ...lazyPage(() => import('@/pages/collection/CollectionPage/CollectionPage')) },
					{ path: ROUTES.documents, ...lazyPage(() => import('@/pages/documents/DocumentsPage/DocumentsPage')) },
				],
			},
			{ path: '*', Component: NotFoundPage },
		],
	},
];

function lazyPage(load: () => Promise<PageModule>): LazyPage {
	return { lazy: async () => ({ Component: (await load()).default }) };
}
