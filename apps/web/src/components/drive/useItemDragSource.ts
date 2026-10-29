import type { DragEvent } from 'react';

import type { NodeDto } from '@archeion/shared';

import { ITEM_DRAG_TYPE, useItemDrag } from './dragContext';
import type { Selection } from './useSelection';

export type ItemDragSource = {
	readonly draggable: true;
	readonly onDragStart: (event: DragEvent<HTMLElement>) => void;
	readonly onDragEnd: () => void;
};

/**
 * Makes a row or a card draggable. Dragging a selected item takes the whole selection along.
 */
export function useItemDragSource(node: NodeDto, selection: Selection | null): ItemDragSource {
	const drag = useItemDrag();

	function handleDragStart(event: DragEvent<HTMLElement>): void {
		const isPartOfSelection = selection !== null && selection.isSelected(node.id);
		const nodes = isPartOfSelection ? selection.selected : [node];

		// Some browsers only start a drag that carries data.
		event.dataTransfer.setData(ITEM_DRAG_TYPE, nodes.map((item) => item.id).join(','));
		event.dataTransfer.effectAllowed = 'move';
		drag.start(nodes);
	}

	return { draggable: true, onDragStart: handleDragStart, onDragEnd: drag.end };
}
