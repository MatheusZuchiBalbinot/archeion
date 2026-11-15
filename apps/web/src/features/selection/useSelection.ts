import { useState, type ChangeEvent } from 'react';

import type { NodeDto } from '@archeion/shared';

import { SELECTION_STATE } from '@/constants/archeion';

import { idsBetween } from './domain/listNavigation/listNavigation';

export type SelectionState = 'none' | 'some' | 'all';

// What a table or a grid needs to show and change which items are selected.
export type Selection = {
	readonly isSelected: (nodeId: string) => boolean;
	readonly selected: ReadonlyArray<NodeDto>;
	readonly onToggle: (node: NodeDto) => void;
	// Adds every item between the last one toggled and this one (a shift-click).
	readonly onSelectRange: (node: NodeDto) => void;
	readonly allState: SelectionState;
	readonly onToggleAll: () => void;
	readonly onSelectAll: () => void;
	readonly clear: () => void;
};

export type SelectionControls = {
	readonly selection: Selection;
	// The same selection, with "select all" and shift-click runs kept to some of the items: a page
	// of several lists gives each its own.
	readonly within: (scope: ReadonlyArray<NodeDto>) => Selection;
	// Only items still listed: one that moved away or went to the trash leaves the selection on its own.
	readonly selected: ReadonlyArray<NodeDto>;
	// Selects exactly these, listed or about to be: the items of pages still on their way count once
	// they arrive.
	readonly selectIds: (ids: ReadonlyArray<string>) => void;
	readonly clear: () => void;
};

/**
 * Which of the listed items are selected, for actions on several at once.
 */
export function useSelection(items: ReadonlyArray<NodeDto>): SelectionControls {
	const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(new Set());
	// Where a shift-click's run starts: the item toggled last.
	const [anchorId, setAnchorId] = useState<string | null>(null);
	const selected = items.filter((item) => selectedIds.has(item.id));
	const allState = stateOf(selected.length, items.length);

	function onToggle(node: NodeDto): void {
		const next = new Set(selectedIds);

		if (!next.delete(node.id)) {
			next.add(node.id);
		}

		setSelectedIds(next);
		setAnchorId(node.id);
	}

	function onSelectRange(node: NodeDto): void {
		selectRangeIn(items, node);
	}

	function selectRangeIn(order: ReadonlyArray<NodeDto>, node: NodeDto): void {
		const run =
			anchorId === null
				? []
				: idsBetween(
						order.map((item) => item.id),
						anchorId,
						node.id,
					);

		// No anchor yet, or it left the list: the click selects just this one, and anchors there.
		if (run.length === 0) {
			onToggle(node);

			return;
		}

		setSelectedIds(new Set([...selectedIds, ...run]));
		setAnchorId(node.id);
	}

	function onToggleAll(): void {
		setSelectedIds(allState === SELECTION_STATE.all ? new Set() : new Set(items.map((item) => item.id)));
	}

	function onSelectAll(): void {
		setSelectedIds(new Set(items.map((item) => item.id)));
	}

	function clear(): void {
		setSelectedIds(new Set());
	}

	function isSelected(nodeId: string): boolean {
		return selectedIds.has(nodeId);
	}

	function within(scope: ReadonlyArray<NodeDto>): Selection {
		const scopeIds = new Set<string>(scope.map((item) => item.id));
		const scopeState = stateOf(scope.filter((item) => selectedIds.has(item.id)).length, scope.length);

		function selectScope(): void {
			setSelectedIds(new Set([...selectedIds, ...scopeIds]));
		}

		function toggleScope(): void {
			if (scopeState !== SELECTION_STATE.all) {
				selectScope();

				return;
			}

			setSelectedIds(new Set([...selectedIds].filter((id) => !scopeIds.has(id))));
		}

		return {
			isSelected,
			selected,
			onToggle,
			onSelectRange: (node) => selectRangeIn(scope, node),
			allState: scopeState,
			onToggleAll: toggleScope,
			onSelectAll: selectScope,
			clear,
		};
	}

	return {
		selection: { isSelected, selected, onToggle, onSelectRange, allState, onToggleAll, onSelectAll, clear },
		within,
		selected,
		selectIds: (ids) => setSelectedIds(new Set(ids)),
		clear,
	};
}

/**
 * A row's or a card's checkbox changed: with Shift held it selects the run from the last one
 * toggled, as file managers do; otherwise it toggles this one. Space on the box is a plain toggle.
 */
export function changeSelection(event: ChangeEvent<HTMLInputElement>, node: NodeDto, selection: Selection): void {
	const isRange = event.nativeEvent instanceof MouseEvent && event.nativeEvent.shiftKey;

	if (isRange) {
		selection.onSelectRange(node);

		return;
	}

	selection.onToggle(node);
}

function stateOf(selectedCount: number, total: number): SelectionState {
	if (selectedCount === 0) {
		return 'none';
	}

	return selectedCount === total ? 'all' : 'some';
}
