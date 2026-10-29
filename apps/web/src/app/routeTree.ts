import type { RouteObject } from 'react-router';

import AppLayout from '@/components/layout/AppLayout';
import RequireSession from '@/components/session/RequireSession';
import FolderPage from '@/pages/folder/FolderPage';
import NotFoundPage from '@/pages/notFound/NotFoundPage';
import RecentPage from '@/pages/recent/RecentPage';
import SearchPage from '@/pages/search/SearchPage';
import SharePage from '@/pages/share/SharePage';
import SharedPage from '@/pages/shared/SharedPage';
import SignInPage from '@/pages/signIn/SignInPage';
import StarredPage from '@/pages/starred/StarredPage';
import TrashPage from '@/pages/trash/TrashPage';

import { ROUTES } from './routes';

// Shared by the browser router and the memory router of the tests.
export const ROUTE_TREE: RouteObject[] = [
	{
		Component: AppLayout,
		children: [
			{ path: ROUTES.signIn, Component: SignInPage },
			// Public: whoever has the link may open it, signed in or not.
			{ path: ROUTES.share, Component: SharePage },
			{
				Component: RequireSession,
				children: [
					{ index: true, Component: FolderPage },
					{ path: ROUTES.folder, Component: FolderPage },
					{ path: ROUTES.trash, Component: TrashPage },
					{ path: ROUTES.recent, Component: RecentPage },
					{ path: ROUTES.starred, Component: StarredPage },
					{ path: ROUTES.shared, Component: SharedPage },
					{ path: ROUTES.search, Component: SearchPage },
				],
			},
			{ path: '*', Component: NotFoundPage },
		],
	},
];
