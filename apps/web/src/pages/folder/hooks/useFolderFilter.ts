import { useSearchParams } from 'react-router';

import { itemTypeSchema, MAX_FILTER_LENGTH, type ItemType } from '@archeion/shared';

import { FOLDER_FILTER_TEXT_PARAM, FOLDER_FILTER_TYPE_PARAM } from '@/app/routes';
import type { ChildrenFilter } from '@/domain/childrenFilter';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';

export type FolderFilter = {
	// What the listing asks the server for: the text once typing pauses.
	readonly filter: ChildrenFilter;
	// What the field shows, as typed.
	readonly text: string;
	readonly type: ItemType | null;
	readonly setText: (text: string) => void;
	readonly setType: (type: ItemType | null) => void;
	readonly clear: () => void;
};

const TYPING_DELAY_MS = 250;

/**
 * The filter of the open folder, kept in the address so a reload or Back keeps it, and dropped by
 * opening another folder, whose link carries no filter.
 */
export function useFolderFilter(): FolderFilter {
	const [searchParams, setSearchParams] = useSearchParams();
	const text = searchParams.get(FOLDER_FILTER_TEXT_PARAM) ?? '';
	const type = toItemType(searchParams.get(FOLDER_FILTER_TYPE_PARAM));
	const settledText = useDebouncedValue(text.trim(), TYPING_DELAY_MS);
	const filter: ChildrenFilter = { text: settledText === '' ? null : settledText.slice(0, MAX_FILTER_LENGTH), type };

	// Replaced, not pushed: Back leaves the folder instead of undoing one letter at a time.
	function setParam(name: string, value: string | null): void {
		const next = new URLSearchParams(searchParams);

		next.delete(name);

		if (value !== null && value !== '') {
			next.set(name, value);
		}

		setSearchParams(next, { replace: true });
	}

	function clear(): void {
		const next = new URLSearchParams(searchParams);

		next.delete(FOLDER_FILTER_TEXT_PARAM);
		next.delete(FOLDER_FILTER_TYPE_PARAM);
		setSearchParams(next, { replace: true });
	}

	return {
		filter,
		text,
		type,
		setText: (value: string) => setParam(FOLDER_FILTER_TEXT_PARAM, value),
		setType: (value: ItemType | null) => setParam(FOLDER_FILTER_TYPE_PARAM, value),
		clear,
	};
}

// The address is the person's to edit: anything that is not a known kind means no kind.
function toItemType(value: string | null): ItemType | null {
	const parsed = itemTypeSchema.safeParse(value);

	return parsed.success ? parsed.data : null;
}
