import { useQuery } from '@tanstack/react-query';

import type { LocatedNode } from '@archeion/shared';

import { QUERY_KEYS } from '@/api/queryKeys';
import { queryStateOf, type QueryState } from '@/api/queryState';
import { searchNodes, type SearchFilters } from '@/features/items/data/viewsApi';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';

// Nothing typed: the picker shows the folder it is in instead.
export type FolderSearch = { status: 'idle' } | QueryState<ReadonlyArray<LocatedNode>>;

const TYPING_DELAY_MS = 300;
const FOLDERS_ONLY: SearchFilters = { type: 'folder', modifiedSince: null, size: null };

/**
 * Folders anywhere in the drive whose name contains the text, asked for once typing pauses: a
 * folder deep in the tree is found without opening every folder above it.
 */
export function useFolderSearch(text: string): FolderSearch {
	const settled = useDebouncedValue(text.trim(), TYPING_DELAY_MS);
	const isSearching = settled !== '';
	const query = useQuery({
		queryKey: QUERY_KEYS.search(settled, { type: FOLDERS_ONLY.type, modified: null, size: null }),
		queryFn: () => searchNodes(settled, FOLDERS_ONLY, null),
		enabled: isSearching,
	});

	if (!isSearching) {
		return { status: 'idle' };
	}

	const state = queryStateOf(query);

	if (state.status !== 'ready') {
		return state;
	}

	return { status: 'ready', data: state.data.items };
}
