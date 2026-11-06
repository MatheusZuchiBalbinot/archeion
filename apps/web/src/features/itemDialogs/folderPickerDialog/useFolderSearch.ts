import { useQuery } from '@tanstack/react-query';

import type { LocatedNode } from '@archeion/shared';

import { folderSearchQuery } from '@/api/drive/viewsApi';
import { queryStateOf, type QueryState } from '@/api/queryState';
import { STATUS, TYPING_DELAY_MS } from '@/constants/archeion';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';

// Nothing typed: the picker shows the folder it is in instead.
export type FolderSearch = { status: 'idle' } | QueryState<ReadonlyArray<LocatedNode>>;

/**
 * Folders anywhere in the drive whose name contains the text, asked for once typing pauses: a
 * folder deep in the tree is found without opening every folder above it.
 */
export function useFolderSearch(text: string): FolderSearch {
	const settled = useDebouncedValue(text.trim(), TYPING_DELAY_MS);
	const isSearching = settled !== '';
	const query = useQuery({ ...folderSearchQuery(settled), enabled: isSearching });

	if (!isSearching) {
		return { status: 'idle' };
	}

	const state = queryStateOf(query);

	if (state.status !== STATUS.ready) {
		return state;
	}

	return { status: 'ready', data: state.data.items };
}
