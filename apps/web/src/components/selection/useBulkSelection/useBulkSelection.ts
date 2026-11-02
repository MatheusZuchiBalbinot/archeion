import type { NodeDto } from '@archeion/shared';

import { useEscapeKey } from '@/hooks/useEscapeKey';

import type { BulkBarProps } from '../BulkBar/BulkBar';
import { useBulkActions } from '../useBulkActions/useBulkActions';
import { useSelection, type Selection } from '../useSelection/useSelection';

export type BulkSelectionInput = {
	readonly nodes: ReadonlyArray<NodeDto>;
	// Escape belongs to an open dialog first.
	readonly isDialogOpen: boolean;
	readonly onMove: (nodes: ReadonlyArray<NodeDto>) => void;
	readonly onCollect: (nodes: ReadonlyArray<NodeDto>) => void;
};

export type BulkSelection = {
	readonly selection: Selection;
	// For a page of several lists: the same selection, with "select all" kept to one list.
	readonly within: (scope: ReadonlyArray<NodeDto>) => Selection;
	readonly selected: ReadonlyArray<NodeDto>;
	// What the bar needs, or null while nothing is selected and the bar stays hidden.
	readonly bulkBar: BulkBarProps | null;
};

/**
 * Selecting items on a page and acting on them at once: the same on a folder and on the views
 * across folders. Escape clears the selection.
 */
export function useBulkSelection({ nodes, isDialogOpen, onMove, onCollect }: BulkSelectionInput): BulkSelection {
	const { selection, within, selected, clear } = useSelection(nodes);
	const bulkActions = useBulkActions();
	const hasSelection = selected.length > 0;

	useEscapeKey(hasSelection && !isDialogOpen, clear);

	async function starSelected(): Promise<void> {
		await bulkActions.starAll(selected);
		clear();
	}

	async function trashSelected(): Promise<void> {
		await bulkActions.trashAll(selected);
		clear();
	}

	if (!hasSelection) {
		return { selection, within, selected, bulkBar: null };
	}

	return {
		selection,
		within,
		selected,
		bulkBar: {
			selected,
			onStar: () => void starSelected(),
			onMove: () => onMove(selected),
			onCollect: () => onCollect(selected),
			onTrash: () => void trashSelected(),
			onClear: clear,
		},
	};
}
