import { useState } from 'react';

import type { NodeDto } from '@archeion/shared';

export type SelectionState = 'none' | 'some' | 'all';

// What a table or a grid needs to show and change which items are selected.
export type Selection = {
	readonly isSelected: (nodeId: string) => boolean;
	readonly selected: ReadonlyArray<NodeDto>;
	readonly onToggle: (node: NodeDto) => void;
	readonly allState: SelectionState;
	readonly onToggleAll: () => void;
};

export type SelectionControls = {
	readonly selection: Selection;
	// Only items still listed: one that moved away or went to the trash leaves the selection on its own.
	readonly selected: ReadonlyArray<NodeDto>;
	readonly clear: () => void;
};

/**
 * Which of the listed items are selected, for actions on several at once.
 */
export function useSelection(items: ReadonlyArray<NodeDto>): SelectionControls {
	const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(new Set());
	const selected = items.filter((item) => selectedIds.has(item.id));
	const allState = stateOf(selected.length, items.length);

	function onToggle(node: NodeDto): void {
		const next = new Set(selectedIds);

		if (!next.delete(node.id)) {
			next.add(node.id);
		}

		setSelectedIds(next);
	}

	function onToggleAll(): void {
		setSelectedIds(allState === 'all' ? new Set() : new Set(items.map((item) => item.id)));
	}

	return {
		selection: { isSelected: (nodeId) => selectedIds.has(nodeId), selected, onToggle, allState, onToggleAll },
		selected,
		clear: () => setSelectedIds(new Set()),
	};
}

function stateOf(selectedCount: number, total: number): SelectionState {
	if (selectedCount === 0) {
		return 'none';
	}

	return selectedCount === total ? 'all' : 'some';
}
