import { render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';

import { useRowsInStages } from './useRowsInStages';

const TOTAL = 50;
const FIRST_ROWS = 20;

type RowsProps = {
	readonly drawn: Array<number>;
};

function Rows({ drawn }: RowsProps): null {
	const count = useRowsInStages(TOTAL);

	drawn.push(count);

	return null;
}

// The counts each render drew, for a page opened at `index` of the history `entries`.
function renderRowsAt(entries: ReadonlyArray<string>, index: number): ReadonlyArray<number> {
	const drawn: Array<number> = [];
	const routes = [{ path: '*', element: <Rows drawn={drawn} /> }];
	const router = createMemoryRouter(routes, { initialEntries: [...entries], initialIndex: index });

	render(<RouterProvider router={router} />);

	return drawn;
}

describe('useRowsInStages', () => {
	it('draws the first rows with the data and the rest right after', () => {
		const drawn = renderRowsAt(['/'], 0);

		expect(drawn[0]).toBe(FIRST_ROWS);
		expect(drawn.at(-1)).toBe(TOTAL);
	});

	it('draws them all at once on the way back, for the browser to put the scroll back', () => {
		const drawn = renderRowsAt(['/', '/folders/a'], 1);

		expect(drawn.every((count) => count === TOTAL)).toBe(true);
	});
});
