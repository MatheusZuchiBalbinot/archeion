import type { RouteObject } from 'react-router';

import AppLayout from '@/components/layout/AppLayout';
import HomePage from '@/pages/home/HomePage';
import NotFoundPage from '@/pages/notFound/NotFoundPage';

// Shared by the browser router and the memory router of the tests.
export const ROUTE_TREE: RouteObject[] = [
	{
		Component: AppLayout,
		children: [
			{ index: true, Component: HomePage },
			{ path: '*', Component: NotFoundPage },
		],
	},
];
