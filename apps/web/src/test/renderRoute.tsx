import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, type RenderResult } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';

import { ROUTE_TREE } from '@/app/routeTree';

/**
 * Renders the real route tree at `path`, with a fresh query cache per test.
 */
export function renderRoute(path: string): RenderResult {
	const router = createMemoryRouter(ROUTE_TREE, { initialEntries: [path] });
	const queryClient = new QueryClient();

	return render(
		<QueryClientProvider client={queryClient}>
			<RouterProvider router={router} />
		</QueryClientProvider>,
	);
}
