import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactElement } from 'react';
import { createBrowserRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';

import { MS_PER_SECOND } from '@archeion/shared';

import { queryRetryDelay } from '@/api/apiQuery';

import { ROUTE_TREE } from './routes/routeTree';

const router = createBrowserRouter(ROUTE_TREE);
// What was read in the last half minute is shown as it is when another part of the page, or a return
// to the tab, asks for it again: several components read the same account, and a change made here
// refreshes what it touches through the mutation's invalidations anyway.
// A failure that may pass waits what the server asked, or longer at each try.
const QUERY_DEFAULTS = { queries: { staleTime: 30 * MS_PER_SECOND, retryDelay: queryRetryDelay } };

export default function App(): ReactElement {
	const [queryClient] = useState(() => new QueryClient({ defaultOptions: QUERY_DEFAULTS }));

	return (
		<QueryClientProvider client={queryClient}>
			<RouterProvider router={router} />
		</QueryClientProvider>
	);
}
