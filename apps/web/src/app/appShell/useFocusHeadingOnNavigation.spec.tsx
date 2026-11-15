import { act, render, screen } from '@testing-library/react';
import { useRef, type ReactElement } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';

import { useFocusHeadingOnNavigation } from './useFocusHeadingOnNavigation';

const FIRST_PATH = '/primeira';
const SECOND_PATH = '/segunda';

function Shell(): ReactElement {
	const mainRef = useRef<HTMLElement | null>(null);

	useFocusHeadingOnNavigation(mainRef);

	return <main ref={mainRef} />;
}

describe('useFocusHeadingOnNavigation', () => {
	// A page loaded on demand draws its heading after the navigation: focus must still land on it.
	it('focuses the new page heading once it is drawn after the navigation', async () => {
		const router = createMemoryRouter([{ path: '*', element: <Shell /> }], { initialEntries: [FIRST_PATH] });

		render(<RouterProvider router={router} />);
		await act(() => router.navigate(SECOND_PATH));

		const heading = document.createElement('h1');

		heading.tabIndex = -1;
		heading.textContent = 'Segunda';
		await act(async () => {
			screen.getByRole('main').append(heading);
			await Promise.resolve();
		});

		expect(document.activeElement).toBe(heading);
	});
});
