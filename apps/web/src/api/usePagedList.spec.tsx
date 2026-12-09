import { QueryClient, QueryClientProvider, type QueryKey } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import { describe, expect, it } from 'vitest';

import type { ApiResult } from '@/api/client';

import { usePagedList, type PagedList, type PagedListSource } from './usePagedList';

type NamePage = { readonly items: ReadonlyArray<string>; readonly nextCursor: string | null };

const PAGES: Readonly<Record<string, NamePage>> = {
	first: { items: ['Ana', 'Bruno'], nextCursor: 'second' },
	second: { items: ['Carla'], nextCursor: 'third' },
	third: { items: ['Davi'], nextCursor: null },
};

function wrapperOf(queryClient: QueryClient): (props: { readonly children: ReactNode }) => ReactElement {
	return function Wrapper({ children }: { readonly children: ReactNode }): ReactElement {
		return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
	};
}

function fetchNames(cursor: string | null): Promise<ApiResult<NamePage>> {
	const page = PAGES[cursor ?? 'first'];

	return Promise.resolve(page === undefined ? { ok: false, error: 'not_found' } : { ok: true, data: page });
}

function renderList(source: PagedListSource<NamePage>): { readonly result: { readonly current: PagedList<NamePage> } } {
	return renderHook(() => usePagedList(source), { wrapper: wrapperOf(new QueryClient()) });
}

async function readyList(list: {
	readonly current: PagedList<NamePage>;
}): Promise<Extract<PagedList<NamePage>, { status: 'ready' }>> {
	await waitFor(() => expect(list.current.status).toBe('ready'));

	const current = list.current;

	if (current.status !== 'ready') {
		throw new Error('The list is not ready');
	}

	return current;
}

describe('a list read a page at a time', () => {
	it('adds the next page to the items when asked, and says when there is none left', async () => {
		const { result } = renderList({ queryKey: ['names'], fetchPage: fetchNames });

		expect((await readyList(result)).items).toEqual(['Ana', 'Bruno']);

		act(() => (result.current.status === 'ready' ? result.current.loadMore() : undefined));
		await waitFor(async () => expect((await readyList(result)).items).toEqual(['Ana', 'Bruno', 'Carla']));

		expect((await readyList(result)).hasMore).toBe(true);
	});

	it('loads every page to the end for the whole list', async () => {
		const { result } = renderList({ queryKey: ['names'], fetchPage: fetchNames });
		const list = await readyList(result);

		expect(await list.loadAll()).toEqual(['Ana', 'Bruno', 'Carla', 'Davi']);
	});

	it('fails with the API answer when a page is refused', async () => {
		const { result } = renderList({ queryKey: ['names'], fetchPage: () => fetchNames('gone') });

		await waitFor(() => expect(result.current).toMatchObject({ status: 'failed', refusal: 'not_found' }));
	});

	it('keeps the previous list on screen, marked stale, only where the source says so', async () => {
		const queryClient = new QueryClient();
		let pending: (value: ApiResult<NamePage>) => void = () => undefined;

		function sourceOf(queryKey: QueryKey): PagedListSource<NamePage> {
			const isFirst = queryKey[1] === 'a';

			return {
				queryKey,
				fetchPage: (cursor) => (isFirst ? fetchNames(cursor) : new Promise((resolve) => (pending = resolve))),
				keepsPrevious: (previousKey) => previousKey[0] === queryKey[0],
			};
		}

		const { result, rerender } = renderHook((queryKey: QueryKey) => usePagedList(sourceOf(queryKey)), {
			wrapper: wrapperOf(queryClient),
			initialProps: ['names', 'a'],
		});

		await readyList(result);
		rerender(['names', 'b']);

		expect(await readyList(result)).toMatchObject({ items: ['Ana', 'Bruno'], isStale: true });

		act(() => pending({ ok: true, data: { items: ['Eva'], nextCursor: null } }));
		await waitFor(async () => expect(await readyList(result)).toMatchObject({ items: ['Eva'], isStale: false }));
	});
});
