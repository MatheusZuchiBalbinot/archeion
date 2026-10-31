import { describe, expect, it } from 'vitest';

import { groupItems, modifiedBucketOf, type GroupedNode } from './itemGroups';

const NOW = new Date(2026, 9, 31, 10, 0);

function node(name: string, updatedAt: Date, kind: GroupedNode['kind'] = 'file'): GroupedNode {
	return { kind, name, updatedAt: updatedAt.toISOString() };
}

function sameNode(item: GroupedNode): GroupedNode {
	return item;
}

describe('modifiedBucketOf', () => {
	it.each([
		[new Date(2026, 9, 31, 0, 5), 'today'],
		[new Date(2026, 9, 30, 23, 30), 'yesterday'],
		[new Date(2026, 9, 25, 12, 0), 'week'],
		[new Date(2026, 9, 24, 12, 0), 'month'],
		[new Date(2026, 9, 2, 12, 0), 'month'],
		[new Date(2026, 9, 1, 12, 0), 'older'],
	])('puts %s in %s', (date, bucket) => {
		expect(modifiedBucketOf(date, NOW)).toBe(bucket);
	});

	it('counts a moment ahead of the clock as today', () => {
		expect(modifiedBucketOf(new Date(2026, 9, 31, 11, 0), NOW)).toBe('today');
	});
});

describe('groupItems', () => {
	const items = [
		node('report.pdf', new Date(2026, 8, 1)),
		node('Trips', new Date(2026, 9, 31, 9, 0), 'folder'),
		node('photo.jpg', new Date(2026, 9, 30, 9, 0)),
		node('notes.md', new Date(2026, 9, 31, 8, 0)),
		node('notes', new Date(2026, 9, 31, 8, 0)),
	];

	it('keeps everything in one group without grouping', () => {
		const groups = groupItems({ items, by: 'none', nodeOf: sameNode, now: NOW });

		expect(groups).toEqual([{ key: 'all', label: { by: 'none' }, items }]);
	});

	it('groups by kind with folders first and keeps the order inside each group', () => {
		const groups = groupItems({ items, by: 'kind', nodeOf: sameNode, now: NOW });

		expect(groups.map((group) => group.key)).toEqual(['folder', 'document', 'image', 'other']);
		expect(groups[1]?.items.map((item) => item.name)).toEqual(['report.pdf', 'notes.md']);
	});

	it('groups by how long ago each item changed, newest first, leaving empty buckets out', () => {
		const groups = groupItems({ items, by: 'modified', nodeOf: sameNode, now: NOW });

		expect(groups.map((group) => group.label)).toEqual([
			{ by: 'modified', bucket: 'today' },
			{ by: 'modified', bucket: 'yesterday' },
			{ by: 'modified', bucket: 'older' },
		]);
		expect(groups[0]?.items.map((item) => item.name)).toEqual(['Trips', 'notes.md', 'notes']);
	});
});
