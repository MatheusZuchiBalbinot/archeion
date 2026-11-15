import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, type RenderResult } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';

import { ROUTE_TREE } from '@/app/routes/routeTree';

type RenderedRoute = RenderResult & {
	// For what a test does as the browser would: Back, a reload's address.
	readonly router: ReturnType<typeof createMemoryRouter>;
};

// A failed query tries again at once: the app's waits would outlast a test.
const TEST_QUERY_DEFAULTS = { queries: { retryDelay: 0 } };

/**
 * Renders the real route tree at `path`, with a fresh query cache per test.
 */
export function renderRoute(path: string): RenderedRoute {
	const router = createMemoryRouter(ROUTE_TREE, { initialEntries: [path] });
	const queryClient = new QueryClient({ defaultOptions: TEST_QUERY_DEFAULTS });
	const rendered = render(
		<QueryClientProvider client={queryClient}>
			<RouterProvider router={router} />
		</QueryClientProvider>,
	);

	return { ...rendered, router };
}
