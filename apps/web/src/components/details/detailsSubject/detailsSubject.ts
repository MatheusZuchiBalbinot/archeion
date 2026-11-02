import type { NodeDto } from '@archeion/shared';

import type { DriveItem } from '@/components/nodes/driveItem/driveItem';

import type { DetailsSubject } from '../DetailsPanel/DetailsPanel';

export type DetailsSubjectInput = {
	// The item picked from its menu, if any.
	readonly pickedId: string | null;
	readonly selected: ReadonlyArray<NodeDto>;
	// The items on the page, with the folder each one is in.
	readonly items: ReadonlyArray<DriveItem>;
	// What to describe when nothing is picked or selected: the folder on screen, or nothing.
	readonly fallback: DetailsSubject | null;
};

/**
 * What the details panel describes: the item picked from its menu, else what is selected (one item,
 * or a summary of several), else the fallback. An item that left the page (moved, sent to the
 * trash) falls back too.
 */
export function pickDetailsSubject(input: DetailsSubjectInput): DetailsSubject | null {
	const isSeveralSelected = input.pickedId === null && input.selected.length > 1;

	if (isSeveralSelected) {
		return { kind: 'selection', nodes: input.selected };
	}

	const [onlySelected] = input.selected.length === 1 ? input.selected : [];
	const targetId = input.pickedId ?? onlySelected?.id ?? null;
	const target = targetId === null ? undefined : input.items.find((item) => item.node.id === targetId);

	if (target === undefined) {
		return input.fallback;
	}

	return { kind: 'item', node: target.node, location: target.location };
}
