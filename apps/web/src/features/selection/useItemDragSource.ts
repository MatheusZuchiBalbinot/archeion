import type { DragEvent } from 'react';
import { useTranslation } from 'react-i18next';

import type { NodeDto } from '@archeion/shared';

import { ITEM_DRAG_TYPE, useItemDrag } from './dragContext';
import selectionStyles from './selection.module.css';
import type { Selection } from './useSelection';

export type ItemDragSource = {
	readonly draggable: true;
	readonly onDragStart: (event: DragEvent<HTMLElement>) => void;
	readonly onDragEnd: () => void;
};

// Where the pointer holds the chip: just inside its top left corner.
const DRAG_PREVIEW_OFFSET = 14;

/**
 * Makes a row or a card draggable. Dragging a selected item takes the whole selection along.
 */
export function useItemDragSource(node: NodeDto, selection: Selection | null): ItemDragSource {
	const { t } = useTranslation();
	const drag = useItemDrag();

	function handleDragStart(event: DragEvent<HTMLElement>): void {
		const isPartOfSelection = selection !== null && selection.isSelected(node.id);
		const nodes = isPartOfSelection ? selection.selected : [node];

		// Some browsers only start a drag that carries data.
		event.dataTransfer.setData(ITEM_DRAG_TYPE, nodes.map((item) => item.id).join(','));
		event.dataTransfer.effectAllowed = 'move';
		showDragPreview(event, nodes.length === 1 ? node.name : t('drag.items', { count: nodes.length }));
		drag.start(nodes);
	}

	return { draggable: true, onDragStart: handleDragStart, onDragEnd: drag.end };
}

// What follows the pointer: a small chip with the name or the count, not the browser's faded copy of
// the whole row. The browser takes its picture at once, so the chip leaves on the next frame.
function showDragPreview(event: DragEvent<HTMLElement>, label: string): void {
	const preview = document.createElement('div');

	preview.className = selectionStyles.dragPreview ?? '';
	preview.textContent = label;
	document.body.append(preview);
	// Scheduled first, so the chip goes even if the browser refuses the picture.
	requestAnimationFrame(() => preview.remove());
	event.dataTransfer.setDragImage(preview, DRAG_PREVIEW_OFFSET, DRAG_PREVIEW_OFFSET);
}
