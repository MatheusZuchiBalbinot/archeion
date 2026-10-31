import { describe, expect, it } from 'vitest';

import { file, folder, ROOT_FOLDER_ID } from '@/test/mockApi';

import { summarizeSelection } from './selectionSummary';

const PHOTO = file('01900000-0000-7000-8000-000000000051', ROOT_FOLDER_ID, 'praia.png', 300);
const OTHER_PHOTO = file('01900000-0000-7000-8000-000000000052', ROOT_FOLDER_ID, 'serra.jpg', 200);
const CONTRACT = {
	...file('01900000-0000-7000-8000-000000000053', ROOT_FOLDER_ID, 'contrato.pdf', 50),
	isStarred: true,
	updatedAt: '2026-10-30T10:00:00.000Z',
};
const HOME = folder('01900000-0000-7000-8000-000000000054', ROOT_FOLDER_ID, 'Casa');

describe('summarizeSelection', () => {
	it('counts files and folders, adds the files’ bytes, and orders the kinds by how many', () => {
		const summary = summarizeSelection([PHOTO, CONTRACT, HOME, OTHER_PHOTO]);

		expect(summary).toMatchObject({ files: 3, folders: 1, fileBytes: 550, starred: 1 });
		expect(summary.categories).toEqual([
			{ category: 'image', count: 2 },
			{ category: 'document', count: 1 },
		]);
		expect(summary.lastModified?.toISOString()).toBe('2026-10-30T10:00:00.000Z');
	});

	it('has no last change without items', () => {
		expect(summarizeSelection([]).lastModified).toBeNull();
	});
});
