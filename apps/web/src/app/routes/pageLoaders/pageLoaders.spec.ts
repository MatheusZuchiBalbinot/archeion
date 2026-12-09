import { createElement, type ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { ROUTES } from '@/constants/archeion';

import { PAGE_LOADERS, prefetchPage } from './pageLoaders';

describe('prefetchPage', () => {
	it('asks for the code of the page a link leads to, its query aside', () => {
		const load = vi.spyOn(PAGE_LOADERS, ROUTES.search).mockResolvedValue({ default: EmptyPage });

		prefetchPage(`${ROUTES.search}?q=contrato`);

		expect(load).toHaveBeenCalledTimes(1);
	});

	it('finds the page of a route with parameters', () => {
		const load = vi.spyOn(PAGE_LOADERS, ROUTES.folder).mockResolvedValue({ default: EmptyPage });

		prefetchPage('/folders/01900000-0000-7000-8000-000000000001');

		expect(load).toHaveBeenCalledTimes(1);
	});

	it('does nothing for a path that is not a page', () => {
		expect(() => prefetchPage('/nowhere/at/all')).not.toThrow();
	});
});

function EmptyPage(): ReactElement {
	return createElement('main');
}
