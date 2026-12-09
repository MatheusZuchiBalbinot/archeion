import { beforeAll } from 'vitest';

import { PAGE_LOADERS } from '@/app/routes/pageLoaders/pageLoaders';

type PageRoute = keyof typeof PAGE_LOADERS;

// A cold import of a page transforms hundreds of modules; beside the API's suites it has taken
// longer than a query's 5 s wait, and longer than the 10 s a hook gets by default.
const PAGE_LOAD_TIMEOUT_MS = 30_000;

/**
 * Imports the pages a spec file opens before its first test, so the first query of that test waits
 * only for the page's data and not for its code as well.
 */
export function loadPagesFirst(routes: ReadonlyArray<PageRoute>): void {
	beforeAll(async () => {
		await Promise.all(routes.map((route) => PAGE_LOADERS[route]()));
	}, PAGE_LOAD_TIMEOUT_MS);
}
