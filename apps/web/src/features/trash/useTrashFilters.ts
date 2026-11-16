import { useState } from 'react';
import { useSearchParams } from 'react-router';

import { TRASH_SORT, trashSortSchema, type ItemType, type TrashSort } from '@archeion/shared';

import { TRASH_FILTER_PARAM, TRASH_SORT_PARAM, TYPING_DELAY_MS, VIEW_TYPE_PARAM } from '@/constants/archeion';
import { toItemType } from '@/domain/folders/itemType';
import { useAddressMirror } from '@/hooks/useAddressMirror';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';

import type { TrashFilters } from './useTrashListing';

export type TrashFilterState = {
	// What the listing asks the server for: the text once typing pauses.
	readonly applied: TrashFilters;
	// What the name field shows, as typed.
	readonly typedText: string;
	readonly isFiltering: boolean;
	readonly setText: (text: string) => void;
	readonly setType: (type: ItemType | null) => void;
	readonly setSort: (sort: TrashSort) => void;
	readonly clear: () => void;
};

/**
 * The trash's name, kind and order, read from the address once; the address follows them after.
 */
export function useTrashFilters(): TrashFilterState {
	const [searchParams] = useSearchParams();
	const [typedText, setText] = useState(() => searchParams.get(TRASH_FILTER_PARAM) ?? '');
	const settledText = useDebouncedValue(typedText.trim(), TYPING_DELAY_MS);
	const [sort, setSort] = useState(() => trashSortOf(searchParams.get(TRASH_SORT_PARAM)));
	const [type, setType] = useState(() => toItemType(searchParams.get(VIEW_TYPE_PARAM)));
	const text = settledText === '' ? null : settledText;

	useAddressMirror({ [TRASH_FILTER_PARAM]: settledText, [TRASH_SORT_PARAM]: sort === TRASH_SORT.recent ? null : sort, [VIEW_TYPE_PARAM]: type });

	function clear(): void {
		setText('');
		setType(null);
	}

	return { applied: { text, type, sort }, typedText, isFiltering: text !== null || type !== null, setText, setType, setSort, clear };
}

function trashSortOf(value: string | null): TrashSort {
	const parsed = trashSortSchema.safeParse(value);

	return parsed.success ? parsed.data : TRASH_SORT.recent;
}
