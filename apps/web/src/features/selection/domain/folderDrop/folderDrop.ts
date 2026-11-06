import type { NodeDto, NodeId } from '@archeion/shared';

// A folder items may be dropped on, with the folders above it as far as the page knows them.
export type DropFolder = {
	readonly id: NodeId;
	readonly name: string;
	readonly ancestorIds: ReadonlyArray<NodeId>;
};

export type DropVerdict =
	// A folder would end up inside itself or inside one of its own subfolders.
	| { readonly kind: 'refused' }
	// Everything dragged is already there.
	| { readonly kind: 'nothingToMove' }
	| { readonly kind: 'accepted'; readonly nodes: ReadonlyArray<NodeDto> };

/**
 * What dropping the dragged items on a folder would do. A folder cannot go into itself nor into a
 * folder below it; items already in the folder stay where they are. The API checks the hierarchy
 * too; this only lets the page say no before the drop instead of after.
 */
export function dropInto(dragged: ReadonlyArray<NodeDto>, target: DropFolder): DropVerdict {
	const isIntoItself = dragged.some((node) => isAtOrAbove(node, target));

	if (isIntoItself) {
		return { kind: 'refused' };
	}

	const nodes = dragged.filter((node) => node.parentId !== target.id);

	if (nodes.length === 0) {
		return { kind: 'nothingToMove' };
	}

	return { kind: 'accepted', nodes };
}

// A listed folder as a drop target: of the folders above it, a list knows its parent.
export function dropFolderOf(node: NodeDto): DropFolder {
	return { id: node.id, name: node.name, ancestorIds: node.parentId === null ? [] : [node.parentId] };
}

function isAtOrAbove(node: NodeDto, target: DropFolder): boolean {
	return node.id === target.id || target.ancestorIds.includes(node.id);
}
