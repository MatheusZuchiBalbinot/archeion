import { describe, expect, it } from 'vitest';

import type { LocatedNode, UsageResponse } from '@archeion/shared';

import { file, folder, ROOT_FOLDER_ID } from '@/test/mockApi';

import { reclaimableBytesOf, sharesByCategory, totalBytesOf } from './storageShares';

// The root's id, branded as the schema makes it.
const ROOT = folder(ROOT_FOLDER_ID, null, '');
const AT_ROOT = { id: ROOT.id, name: '', isRoot: true };

// A real node id from a short tag: the ids are checked as UUIDs.
function idOf(tag: number): string {
	return `01900000-0000-7000-8000-${String(tag).padStart(12, '0')}`;
}

function located(tag: number, sizeBytes: number): LocatedNode {
	return { node: file(idOf(tag), ROOT_FOLDER_ID, `arquivo ${String(tag)}.pdf`, sizeBytes), location: AT_ROOT, sharedUntil: null };
}

describe('sharesByCategory', () => {
	it('adds up the bytes and files of each kind, largest first', () => {
		const usage: UsageResponse = {
			usedBytes: 700,
			quotaBytes: 1000,
			itemCount: 6,
			itemLimit: 100,
			byContentType: [
				{ contentType: 'image/png', bytes: 100, files: 1 },
				{ contentType: 'application/pdf', bytes: 200, files: 2 },
				{ contentType: 'image/jpeg', bytes: 400, files: 3 },
			],
		};

		expect(sharesByCategory(usage)).toEqual([
			{ category: 'image', bytes: 500, files: 4 },
			{ category: 'document', bytes: 200, files: 2 },
		]);
	});
});

describe('reclaimableBytesOf', () => {
	it('counts every copy but one in each group', () => {
		const groups = [{ items: [located(1, 300), located(2, 300), located(3, 300)] }, { items: [located(4, 50), located(5, 50)] }];

		expect(reclaimableBytesOf(groups)).toBe(650);
	});

	it('frees nothing without groups', () => {
		expect(reclaimableBytesOf([])).toBe(0);
	});
});

describe('totalBytesOf', () => {
	it('adds the files and counts folders as nothing', () => {
		const inFolder = { node: folder(idOf(6), ROOT_FOLDER_ID, 'Casa'), location: AT_ROOT, sharedUntil: null };

		expect(totalBytesOf([located(1, 10), located(2, 20), inFolder])).toBe(30);
	});
});
