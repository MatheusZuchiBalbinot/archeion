import { describe, expect, it } from 'vitest';

import { file, folder, ROOT_FOLDER_ID } from '@/test/mockApi';

import { pickDetailsSubject } from './detailsSubject';

const ROOT = folder(ROOT_FOLDER_ID, null, '');
const HERE = { id: ROOT.id, name: '', isRoot: true };
const CASA = folder('01900000-0000-7000-8000-000000000003', ROOT_FOLDER_ID, 'Casa');
const NOTES = file('01900000-0000-7000-8000-000000000030', ROOT_FOLDER_ID, 'notas.txt', 10);
const ITEMS = [CASA, NOTES].map((node) => ({ node, location: HERE, sharedUntil: null, childCount: null }));
const FALLBACK = { kind: 'item', node: ROOT, location: null } as const;

describe('pickDetailsSubject', () => {
	it('prefers the item picked from its menu over the selection', () => {
		expect(
			pickDetailsSubject({ pickedId: NOTES.id, selected: [CASA, NOTES], items: ITEMS, fallback: FALLBACK }),
		).toMatchObject({
			kind: 'item',
			node: NOTES,
		});
	});

	it('takes the one selected item, and sums up several', () => {
		expect(pickDetailsSubject({ pickedId: null, selected: [CASA], items: ITEMS, fallback: FALLBACK })).toMatchObject({
			kind: 'item',
			node: CASA,
		});
		expect(pickDetailsSubject({ pickedId: null, selected: [CASA, NOTES], items: ITEMS, fallback: FALLBACK })).toEqual({
			kind: 'selection',
			nodes: [CASA, NOTES],
		});
	});

	it('falls back when the picked item is no longer on the page', () => {
		expect(pickDetailsSubject({ pickedId: 'gone', selected: [], items: ITEMS, fallback: null })).toBeNull();
	});
});
