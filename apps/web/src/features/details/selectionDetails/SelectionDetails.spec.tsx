import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it } from 'vitest';

import { file, ROOT_FOLDER_ID } from '@/test/mockApi';

import SelectionDetails from './SelectionDetails';

const SELECTED_COUNT = 11;
const LISTED_AT_FIRST = 8;
const NODES = Array.from({ length: SELECTED_COUNT }, (_, index) =>
	file(
		`01900000-0000-7000-8000-${String(index + 1).padStart(12, '0')}`,
		ROOT_FOLDER_ID,
		`nota ${String(index + 1)}.txt`,
		10,
	),
);

describe('SelectionDetails', () => {
	it('lists the first names, and the rest on request', async () => {
		render(<SelectionDetails nodes={NODES} />);

		const user = userEvent.setup();
		const toggle = screen.getByRole('button', {
			name: i18n.t('details.selection.showMore', { count: SELECTED_COUNT - LISTED_AT_FIRST }),
		});

		expect(screen.getAllByRole('listitem')).toHaveLength(LISTED_AT_FIRST);
		expect(toggle.getAttribute('aria-expanded')).toBe('false');

		await user.click(toggle);

		expect(screen.getAllByRole('listitem')).toHaveLength(SELECTED_COUNT);
		expect(screen.getByText('nota 11.txt')).toBeDefined();
		expect(
			screen.getByRole('button', { name: i18n.t('details.selection.showLess') }).getAttribute('aria-expanded'),
		).toBe('true');
	});
});
