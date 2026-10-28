import type { RouteObject } from 'react-router';

import AppLayout from '@/components/layout/AppLayout';
import RequireSession from '@/components/session/RequireSession';
import FolderPage from '@/pages/folder/FolderPage';
import NotFoundPage from '@/pages/notFound/NotFoundPage';
import SignInPage from '@/pages/signIn/SignInPage';
import TrashPage from '@/pages/trash/TrashPage';

import { ROUTES } from './routes';

// Shared by the browser router and the memory router of the tests.
export const ROUTE_TREE: RouteObject[] = [
	{
		Component: AppLayout,
		children: [
			{ path: ROUTES.signIn, Component: SignInPage },
			{
				Component: RequireSession,
				children: [
					{ index: true, Component: FolderPage },
					{ path: ROUTES.folder, Component: FolderPage },
					{ path: ROUTES.trash, Component: TrashPage },
				],
			},
			{ path: '*', Component: NotFoundPage },
		],
	},
];
