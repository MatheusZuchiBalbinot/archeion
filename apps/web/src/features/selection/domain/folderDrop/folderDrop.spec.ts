import { describe, expect, it } from 'vitest';

import type { NodeDto, NodeId } from '@archeion/shared';

import { file, folder, ROOT_FOLDER_ID } from '@/test/mockApi';

import { dropInto, type DropFolder } from './folderDrop';

const TRIPS = folder('01900000-0000-7000-8000-0000000000a1', ROOT_FOLDER_ID, 'Viagens');
const LISBON = folder('01900000-0000-7000-8000-0000000000a2', TRIPS.id, 'Lisboa');
const PHOTOS = folder('01900000-0000-7000-8000-0000000000a3', LISBON.id, 'Fotos');
const NOTES = file('01900000-0000-7000-8000-0000000000a4', ROOT_FOLDER_ID, 'notas.txt', 12);

function target(node: NodeDto, ancestorIds: ReadonlyArray<NodeId>): DropFolder {
	return { id: node.id, name: node.name, ancestorIds };
}

describe('dropInto', () => {
	it('moves what is dragged into another folder', () => {
		expect(dropInto([NOTES], target(TRIPS, [ROOT_FOLDER_ID]))).toEqual({ kind: 'accepted', nodes: [NOTES] });
	});

	it('refuses a folder dropped on itself', () => {
		expect(dropInto([TRIPS], target(TRIPS, [ROOT_FOLDER_ID]))).toEqual({ kind: 'refused' });
	});

	it('refuses a folder dropped into one of its own subfolders, however deep', () => {
		expect(dropInto([TRIPS], target(PHOTOS, [ROOT_FOLDER_ID, TRIPS.id, LISBON.id]))).toEqual({ kind: 'refused' });
	});

	it('refuses the whole drop when any one of the dragged folders would go into itself', () => {
		expect(dropInto([NOTES, LISBON], target(PHOTOS, [ROOT_FOLDER_ID, TRIPS.id, LISBON.id]))).toEqual({
			kind: 'refused',
		});
	});

	it('takes a folder up into one of its ancestors', () => {
		expect(dropInto([PHOTOS], target(TRIPS, [ROOT_FOLDER_ID]))).toEqual({ kind: 'accepted', nodes: [PHOTOS] });
	});

	it('has nothing to move when everything is already in the folder', () => {
		expect(dropInto([LISBON], target(TRIPS, [ROOT_FOLDER_ID]))).toEqual({ kind: 'nothingToMove' });
	});

	it('moves only what is not already there', () => {
		expect(dropInto([LISBON, NOTES], target(TRIPS, [ROOT_FOLDER_ID]))).toEqual({ kind: 'accepted', nodes: [NOTES] });
	});
});
