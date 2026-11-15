import { useState } from 'react';

import { NODE_KIND, type FileDto, type NodeDto } from '@archeion/shared';

import { SELECTION_STATE } from '@/constants/archeion';
import { useFileDownload } from '@/features/items/data/useFileDownload';
import { keepFocusThroughRemovalOf } from '@/features/items/focusAfterRemoval';
import { useEscapeKey } from '@/hooks/useEscapeKey';

import type { BulkBarProps, WholeListChoice } from './BulkBar';
import { useBulkActions } from './useBulkActions';
import { useSelection, type Selection } from './useSelection';

export type BulkSelectionInput = {
	readonly nodes: ReadonlyArray<NodeDto>;
	// Escape belongs to an open dialog first.
	readonly isDialogOpen: boolean;
	readonly onMove: (nodes: ReadonlyArray<NodeDto>) => void;
	readonly onCollect: (nodes: ReadonlyArray<NodeDto>) => void;
	// The ids of the whole list, its pages not loaded yet included; null when every page is loaded.
	readonly loadAll: (() => Promise<ReadonlyArray<string>>) | null;
};

// Each download sends the page to a link; too close together, the browser keeps only the last.
const DOWNLOAD_SPACING_MS = 400;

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
export function useBulkSelection({ nodes, isDialogOpen, onMove, onCollect, loadAll }: BulkSelectionInput): BulkSelection {
	const { selection, within, selected, selectIds, clear } = useSelection(nodes);
	const [isSelectingAll, setIsSelectingAll] = useState(false);
	const bulkActions = useBulkActions();
	const download = useFileDownload();
	const hasSelection = selected.length > 0;

	useEscapeKey(hasSelection && !isDialogOpen, clear);

	async function starSelected(): Promise<void> {
		await bulkActions.starAll(selected);
		clear();
	}

	async function downloadSelected(): Promise<void> {
		const files = selected.filter((node): node is FileDto => node.kind === NODE_KIND.file);

		for (const [index, file] of files.entries()) {
			if (index > 0) {
				await new Promise((resolve) => setTimeout(resolve, DOWNLOAD_SPACING_MS));
			}

			download(file);
		}
	}

	// "Select all" took only the loaded items: this one brings the rest of the list and takes it too.
	async function selectWholeList(): Promise<void> {
		if (loadAll === null) {
			return;
		}

		setIsSelectingAll(true);
		selectIds(await loadAll());
		setIsSelectingAll(false);
	}

	async function trashSelected(): Promise<void> {
		keepFocusThroughRemovalOf(selected.map((node) => node.id));
		await bulkActions.trashAll(selected);
		clear();
	}

	function wholeListOf(): WholeListChoice | null {
		const isOnlyLoadedSelected = selection.allState === SELECTION_STATE.all && loadAll !== null;

		if (!isOnlyLoadedSelected) {
			return null;
		}

		return { loadedCount: selected.length, isLoading: isSelectingAll, onSelect: () => void selectWholeList() };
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
			onDownload: () => void downloadSelected(),
			onMove: () => onMove(selected),
			onCollect: () => onCollect(selected),
			onTrash: () => void trashSelected(),
			onClear: clear,
			wholeList: wholeListOf(),
		},
	};
}
