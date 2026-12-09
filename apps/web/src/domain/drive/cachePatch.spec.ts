import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { nodeIdSchema, type FolderDto, type NodeDto, type NodeId } from '@archeion/shared';

import { colored, removeNodes, starred, updateNodes, type CachePatch } from './cachePatch';

const FIRST_ID = nodeIdOf('a');
const SECOND_ID = nodeIdOf('b');
const IDS = [FIRST_ID, SECOND_ID, nodeIdOf('c'), nodeIdOf('d')];
const KEYS = ['items', 'pages', 'pageParams', 'node', 'location', 'nextCursor'];
const DATE = '2026-12-01T10:00:00.000Z';

const folderArbitrary: fc.Arbitrary<NodeDto> = fc.record({
	kind: fc.constant('folder' as const),
	id: fc.constantFrom(...IDS),
	parentId: fc.constant(null),
	name: fc.string(),
	createdAt: fc.constant(DATE),
	updatedAt: fc.constant(DATE),
	isStarred: fc.boolean(),
	color: fc.constantFrom(null, 'red' as const, 'blue' as const),
});

const fileArbitrary: fc.Arbitrary<NodeDto> = fc.record({
	kind: fc.constant('file' as const),
	id: fc.constantFrom(...IDS),
	parentId: fc.constant(null),
	name: fc.string(),
	createdAt: fc.constant(DATE),
	updatedAt: fc.constant(DATE),
	isStarred: fc.boolean(),
	sizeBytes: fc.nat(),
	contentType: fc.constant('application/pdf'),
});

const nodeArbitrary = fc.oneof(folderArbitrary, fileArbitrary);

// What a query may hold: nodes alone or wrapped as a view's located node, in pages, lists and
// records of any depth, among other values.
const { tree: treeArbitrary } = fc.letrec<{ tree: unknown }>((tie) => ({
	tree: fc.oneof(
		{ depthSize: 'small' },
		nodeArbitrary,
		fc.record({ node: nodeArbitrary, location: fc.constant({ id: SECOND_ID, name: 'Docs', isRoot: false }) }),
		fc.array(tie('tree'), { maxLength: 4 }),
		fc.dictionary(fc.constantFrom(...KEYS), tie('tree'), { maxKeys: 3 }),
		fc.integer(),
		fc.string(),
		fc.constant(null),
	),
}));

const idsArbitrary = fc
	.uniqueArray(fc.constantFrom(...IDS), { maxLength: IDS.length })
	.map((ids) => new Set<NodeId>(ids));

const patchArbitrary: fc.Arbitrary<(ids: ReadonlySet<NodeId>) => CachePatch> = fc.oneof(
	fc.boolean().map((isStarred) => (ids: ReadonlySet<NodeId>) => updateNodes(ids, starred(isStarred))),
	fc
		.constantFrom(null, 'green' as const)
		.map((color) => (ids: ReadonlySet<NodeId>) => updateNodes(ids, colored(color))),
	fc.constant((ids: ReadonlySet<NodeId>) => removeNodes(ids)),
);

describe('cache patches', () => {
	it('stars a node in every page of a listing and in a view, and leaves the rest as it was', () => {
		const first = folder(FIRST_ID);
		const second = folder(SECOND_ID);
		const listing = { pages: [{ items: [first, second], nextCursor: null }], pageParams: [null] };
		const view = {
			items: [{ node: first, location: { id: SECOND_ID, name: 'Docs', isRoot: false } }],
			nextCursor: null,
		};
		const patch = updateNodes(new Set([FIRST_ID]), starred(true));

		expect(patch(listing)).toEqual({
			pages: [{ items: [{ ...first, isStarred: true }, second], nextCursor: null }],
			pageParams: [null],
		});
		expect(patch(view)).toMatchObject({ items: [{ node: { id: FIRST_ID, isStarred: true } }] });
	});

	it('takes the nodes out of every list, alone or as a located node', () => {
		const first = folder(FIRST_ID);
		const second = folder(SECOND_ID);
		const listing = { pages: [{ items: [first, second], nextCursor: null }], pageParams: [null] };
		const view = {
			items: [{ node: first, location: { id: SECOND_ID, name: 'Docs', isRoot: false } }],
			nextCursor: null,
		};
		const patch = removeNodes(new Set([FIRST_ID]));

		expect(patch(listing)).toEqual({ pages: [{ items: [second], nextCursor: null }], pageParams: [null] });
		expect(patch(view)).toEqual({ items: [], nextCursor: null });
	});

	it('colors folders only', () => {
		const file = { ...folder(FIRST_ID), kind: 'file', sizeBytes: 1, contentType: 'text/plain', color: undefined };

		expect(updateNodes(new Set([FIRST_ID]), colored('red'))([file])).toEqual([file]);
	});

	it('does as the plain rewrite of the same data does', () => {
		fc.assert(
			fc.property(treeArbitrary, idsArbitrary, fc.boolean(), (tree, ids, isStarred) => {
				expect(updateNodes(ids, starred(isStarred))(tree)).toEqual(
					reviveNodes(tree, (node) => (ids.has(node.id) ? { ...node, isStarred } : node)),
				);
				expect(removeNodes(ids)(tree)).toEqual(reviveLists(tree, ids));
			}),
		);
	});

	it('gives back the very same data when it holds none of the nodes', () => {
		fc.assert(
			fc.property(treeArbitrary, patchArbitrary, (tree, patchFor) => {
				const absent = new Set<NodeId>([nodeIdSchema.parse('01900000-0000-7000-8000-0000000000ff')]);

				expect(patchFor(absent)(tree)).toBe(tree);
			}),
		);
	});

	it('changes nothing more the second time', () => {
		fc.assert(
			fc.property(treeArbitrary, idsArbitrary, patchArbitrary, (tree, ids, patchFor) => {
				const patch = patchFor(ids);
				const once = patch(tree);

				expect(patch(once)).toBe(once);
			}),
		);
	});

	it('never changes the data it was given', () => {
		fc.assert(
			fc.property(treeArbitrary, idsArbitrary, patchArbitrary, (tree, ids, patchFor) => {
				const before = structuredClone(tree);

				patchFor(ids)(tree);

				expect(tree).toEqual(before);
			}),
		);
	});
});

function nodeIdOf(letter: string): NodeId {
	return nodeIdSchema.parse(`01900000-0000-7000-8000-00000000000${letter}`);
}

function folder(id: NodeId): FolderDto {
	return {
		kind: 'folder',
		id,
		parentId: null,
		name: 'Viagem',
		createdAt: DATE,
		updatedAt: DATE,
		isStarred: false,
		color: null,
	};
}

// The oracle: JSON's own walk, bottom up, over a copy.
function reviveNodes(tree: unknown, update: (node: NodeDto) => NodeDto): unknown {
	return JSON.parse(JSON.stringify(tree), (_key, value: unknown) => (isNode(value) ? update(value) : value)) as unknown;
}

function reviveLists(tree: unknown, ids: ReadonlySet<NodeId>): unknown {
	function isGone(item: unknown): boolean {
		const wrapped = typeof item === 'object' && item !== null && 'node' in item ? item.node : null;

		return (isNode(item) && ids.has(item.id)) || (isNode(wrapped) && ids.has(wrapped.id));
	}

	return JSON.parse(JSON.stringify(tree), (_key, value: unknown) =>
		Array.isArray(value) ? value.filter((item) => !isGone(item)) : value,
	) as unknown;
}

function isNode(value: unknown): value is NodeDto {
	return typeof value === 'object' && value !== null && 'kind' in value && 'id' in value && 'isStarred' in value;
}
