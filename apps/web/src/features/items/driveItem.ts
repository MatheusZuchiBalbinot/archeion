import type { LocatedNode, NodeDto, NodeLocation } from '@archeion/shared';

// Inside a folder, `location` is null: the page is the location. Across folders (favorites, recent, search) it says
// where the item is.
export type DriveItem = {
	readonly node: NodeDto;
	readonly location: NodeLocation | null;
	readonly sharedUntil: string | null;
	// How many items a folder holds itself, where the listing says (a folder's page); null otherwise.
	readonly childCount: number | null;
};

export type ExtraColumn = 'location' | 'sharedUntil';

export function fromNode(node: NodeDto): DriveItem {
	return { node, location: null, sharedUntil: null, childCount: null };
}

export function fromListedNode(node: NodeDto, childCounts: ReadonlyMap<string, number>): DriveItem {
	return { node, location: null, sharedUntil: null, childCount: childCounts.get(node.id) ?? null };
}

export function fromLocatedNode(located: LocatedNode): DriveItem {
	return { node: located.node, location: located.location, sharedUntil: located.sharedUntil, childCount: null };
}
