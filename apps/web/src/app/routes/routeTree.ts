import type { ComponentType } from 'react';
import type { RouteObject } from 'react-router';

import NotFoundPage from '@/components/ui/feedback/NotFoundPage';
import { ROUTES } from '@/constants/archeion';
import RequireSession from '@/features/session/RequireSession';

import AppErrorPage from '../appErrorPage/AppErrorPage';
import AppLayout from '../appLayout/AppLayout';
import { PAGE_LOADERS, type PageModule } from './pageLoaders';

type LazyPage = { readonly lazy: () => Promise<{ Component: ComponentType }> };

// Shared by the browser router and the memory router of the tests. Every page is fetched when first
// opened, the folder too: the router asks for it while the app waits for `/api/me`, so landing on the
// drive costs no more, and whoever opens a public link does not download the drive.
export const ROUTE_TREE: RouteObject[] = [
	{
		Component: AppLayout,
		// Last resort, for a failure of the layout itself: the page alone.
		ErrorBoundary: AppErrorPage,
		children: [
			{ path: ROUTES.signIn, ...lazyPage(PAGE_LOADERS[ROUTES.signIn]) },
			// The account's steps before a session, and the pages its emailed links open, with or without one.
			{ path: ROUTES.signUp, ...lazyPage(PAGE_LOADERS[ROUTES.signUp]) },
			{ path: ROUTES.verifyEmail, ...lazyPage(PAGE_LOADERS[ROUTES.verifyEmail]) },
			{ path: ROUTES.forgotPassword, ...lazyPage(PAGE_LOADERS[ROUTES.forgotPassword]) },
			{ path: ROUTES.resetPassword, ...lazyPage(PAGE_LOADERS[ROUTES.resetPassword]) },
			{ path: ROUTES.confirmEmail, ...lazyPage(PAGE_LOADERS[ROUTES.confirmEmail]) },
			// Public: whoever has the link may open it, signed in or not.
			{ path: ROUTES.sharedFile, ...lazyPage(PAGE_LOADERS[ROUTES.sharedFile]) },
			{ path: ROUTES.uploadLink, ...lazyPage(PAGE_LOADERS[ROUTES.uploadLink]) },
			{ path: ROUTES.album, ...lazyPage(PAGE_LOADERS[ROUTES.album]) },
			{ path: ROUTES.folderLink, ...lazyPage(PAGE_LOADERS[ROUTES.folderLink]) },
			{
				Component: RequireSession,
				// A page that fails shows the error in its place, the sidebar still there to go elsewhere.
				ErrorBoundary: AppErrorPage,
				children: [
					{ index: true, ...lazyPage(PAGE_LOADERS[ROUTES.home]) },
					{ path: ROUTES.folder, ...lazyPage(PAGE_LOADERS[ROUTES.folder]) },
					{ path: ROUTES.trash, ...lazyPage(PAGE_LOADERS[ROUTES.trash]) },
					{ path: ROUTES.recent, ...lazyPage(PAGE_LOADERS[ROUTES.recent]) },
					{ path: ROUTES.starred, ...lazyPage(PAGE_LOADERS[ROUTES.starred]) },
					{ path: ROUTES.shared, ...lazyPage(PAGE_LOADERS[ROUTES.shared]) },
					{ path: ROUTES.search, ...lazyPage(PAGE_LOADERS[ROUTES.search]) },
					{ path: ROUTES.storage, ...lazyPage(PAGE_LOADERS[ROUTES.storage]) },
					{ path: ROUTES.activity, ...lazyPage(PAGE_LOADERS[ROUTES.activity]) },
					{ path: ROUTES.photos, ...lazyPage(PAGE_LOADERS[ROUTES.photos]) },
					{ path: ROUTES.assistant, ...lazyPage(PAGE_LOADERS[ROUTES.assistant]) },
					{ path: ROUTES.rules, ...lazyPage(PAGE_LOADERS[ROUTES.rules]) },
					{ path: ROUTES.account, ...lazyPage(PAGE_LOADERS[ROUTES.account]) },
					{ path: ROUTES.confirmPassword, ...lazyPage(PAGE_LOADERS[ROUTES.confirmPassword]) },
					{ path: ROUTES.collection, ...lazyPage(PAGE_LOADERS[ROUTES.collection]) },
					{ path: ROUTES.documents, ...lazyPage(PAGE_LOADERS[ROUTES.documents]) },
				],
			},
			{ path: '*', Component: NotFoundPage },
		],
	},
];

function lazyPage(load: () => Promise<PageModule>): LazyPage {
	return { lazy: async () => ({ Component: (await load()).default }) };
}
