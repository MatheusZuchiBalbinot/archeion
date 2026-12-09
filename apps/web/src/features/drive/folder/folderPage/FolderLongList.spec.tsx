import { screen } from '@testing-library/react';
import i18n from 'i18next';
import { describe, expect, it, vi } from 'vitest';

import { ROUTES } from '@/constants/archeion';
import { file, ROOT_FOLDER_ID } from '@/test/mockApi';
import { mockDrive } from '@/test/mockDrive';
import { renderRoute } from '@/test/renderRoute';

const FILE_COUNT = 300;
// The root's two folders come before the files.
const FOLDER_COUNT = 2;
const HEADER_ROWS = 1;
// jsdom lays nothing out, so every row would measure 0 px and the whole list would fit the window:
// rows get the height they have in a browser.
const ROW_HEIGHT_PX = 50;

function giveRowsTheirHeight(): void {
	vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function measured(this: HTMLElement) {
		return this.tagName === 'TR' ? ROW_HEIGHT_PX : 0;
	});
}

function manyFiles(): ReturnType<typeof file>[] {
	return Array.from({ length: FILE_COUNT }, (_, index) => {
		const number = String(index + 1).padStart(3, '0');

		return file(`01900000-0000-7000-8000-000000001${number}`, ROOT_FOLDER_ID, `nota ${number}.txt`, 10);
	});
}

describe('a long folder', () => {
	it('draws only the rows near the screen, and tells screen readers how many rows there are', async () => {
		giveRowsTheirHeight();
		mockDrive({ files: manyFiles() });
		renderRoute(ROUTES.home);

		const table = await screen.findByRole('table', {
			name: i18n.t('folders.tableCaption', { name: i18n.t('folders.rootName') }),
		});
		const drawnItems = table.querySelectorAll('[data-node-id]');

		expect(table.getAttribute('aria-rowcount')).toBe(String(FILE_COUNT + FOLDER_COUNT + HEADER_ROWS));
		expect(drawnItems.length).toBeGreaterThan(0);
		expect(drawnItems.length).toBeLessThan(FILE_COUNT);
		expect(table.querySelector('[data-node-id="01900000-0000-7000-8000-000000001300"]')).toBeNull();
		expect(drawnItems[0]?.getAttribute('aria-rowindex')).toBe(String(HEADER_ROWS + 1));
	});
});
