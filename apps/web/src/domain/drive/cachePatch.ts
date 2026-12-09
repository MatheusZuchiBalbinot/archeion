import { NODE_KIND, type FolderColor, type NodeDto, type NodeId } from '@archeion/shared';

// Made on the page before the API answers. It never changes the data it is given, and gives back the same object
// wherever nothing changed, so React redraws only that.
export type CachePatch = (data: unknown) => unknown;

export type NodeUpdate = (node: NodeDto) => NodeDto;

type Rewrite = {
	// The node in place of this one, or null to look inside it.
	readonly replace: (value: object) => object | null;
	readonly isKept: (item: unknown) => boolean;
};

/** Wherever the query holds it: a listing's pages, a view's located nodes, a search. */
export function updateNodes(nodeIds: ReadonlySet<NodeId>, update: NodeUpdate): CachePatch {
	return (data) =>
		rewriteValue(data, {
			replace: (value) => (isNodeIn(value, nodeIds) ? update(value) : null),
			isKept: () => true,
		});
}

/** Alone or as a view's located node. */
export function removeNodes(nodeIds: ReadonlySet<NodeId>): CachePatch {
	return (data) =>
		rewriteValue(data, {
			replace: () => null,
			isKept: (item) => !isNodeIn(item, nodeIds) && !isNodeIn(wrappedNodeOf(item), nodeIds),
		});
}

export function starred(isStarred: boolean): NodeUpdate {
	return (node) => (node.isStarred === isStarred ? node : { ...node, isStarred });
}

// A file wears no color: it stays as it is.
export function colored(color: FolderColor | null): NodeUpdate {
	return (node) => {
		const isUnchanged = node.kind !== NODE_KIND.folder || node.color === color;

		return isUnchanged ? node : { ...node, color };
	};
}

function rewriteValue(value: unknown, rewrite: Rewrite): unknown {
	if (Array.isArray(value)) {
		return rewriteList(value, rewrite);
	}

	if (!isPlainObject(value)) {
		return value;
	}

	return rewrite.replace(value) ?? rewriteFields(value, rewrite);
}

function rewriteList(list: ReadonlyArray<unknown>, rewrite: Rewrite): ReadonlyArray<unknown> {
	const kept = list.filter(rewrite.isKept);
	const items = kept.map((item) => rewriteValue(item, rewrite));
	const isSame = kept.length === list.length && items.every((item, index) => item === list[index]);

	return isSame ? list : items;
}

function rewriteFields(record: Record<string, unknown>, rewrite: Rewrite): Record<string, unknown> {
	const entries = Object.entries(record).map(([key, field]) => [key, rewriteValue(field, rewrite)] as const);
	const isSame = entries.every(([key, field]) => field === record[key]);

	return isSame ? record : Object.fromEntries(entries);
}

// Only plain data is walked: what a query keeps is what came from JSON.
function isPlainObject(value: unknown): value is Record<string, unknown> {
	if (typeof value !== 'object' || value === null) {
		return false;
	}

	const prototype: unknown = Object.getPrototypeOf(value);

	return prototype === Object.prototype || prototype === null;
}

function isNodeIn(value: unknown, nodeIds: ReadonlySet<NodeId>): value is NodeDto {
	return isNode(value) && nodeIds.has(value.id);
}

function isNode(value: unknown): value is NodeDto {
	if (!isPlainObject(value)) {
		return false;
	}

	const isKind = value['kind'] === NODE_KIND.folder || value['kind'] === NODE_KIND.file;

	return (
		isKind &&
		typeof value['id'] === 'string' &&
		typeof value['name'] === 'string' &&
		typeof value['isStarred'] === 'boolean'
	);
}

// A view's item carries its node with where it is.
function wrappedNodeOf(item: unknown): unknown {
	return isPlainObject(item) ? item['node'] : null;
}
