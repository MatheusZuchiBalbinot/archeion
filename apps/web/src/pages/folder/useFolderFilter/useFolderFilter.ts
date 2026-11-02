import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';

import { itemTypeSchema, MAX_FILTER_LENGTH, type ItemType } from '@archeion/shared';

import { FOLDER_FILTER_TEXT_PARAM, FOLDER_FILTER_TYPE_PARAM } from '@/constants/routes';
import type { ChildrenFilter } from '@/domain/folders/childrenFilter';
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

const TYPING_DELAY_MS = 300;

/**
 * The filter of the open folder, kept in the address so a reload keeps it, and dropped by opening
 * another folder, whose link carries no filter. The text reaches the server and the address only
 * once typing pauses, so each key redraws the field alone; emptying the field applies at once.
 */
export function useFolderFilter(): FolderFilter {
	const [searchParams, setSearchParams] = useSearchParams();
	// The page owns the filter, read from the address once (each folder mounts anew): the address
	// only reflects it, so a write that lands late can never bring back an older value.
	const [text, setText] = useState(() => searchParams.get(FOLDER_FILTER_TEXT_PARAM) ?? '');
	const [type, setType] = useState(() => toItemType(searchParams.get(FOLDER_FILTER_TYPE_PARAM)));
	const trimmed = text.trim();
	const settledText = useDebouncedValue(trimmed, TYPING_DELAY_MS);
	const appliedText = trimmed === '' ? '' : settledText.slice(0, MAX_FILTER_LENGTH);
	const filter: ChildrenFilter = { text: appliedText === '' ? null : appliedText, type };

	// The address follows the filter, replaced and not pushed: Back leaves the folder instead of
	// undoing one word at a time.
	useEffect(() => {
		const next = withParam(withParam(searchParams, FOLDER_FILTER_TEXT_PARAM, appliedText), FOLDER_FILTER_TYPE_PARAM, type);

		if (next.toString() === searchParams.toString()) {
			return;
		}

		setSearchParams(next, { replace: true });
	}, [appliedText, type, searchParams, setSearchParams]);

	function clear(): void {
		setText('');
		setType(null);
	}

	return { filter, text, type, setText, setType, clear };
}

function withParam(searchParams: URLSearchParams, name: string, value: string | null): URLSearchParams {
	const next = new URLSearchParams(searchParams);

	next.delete(name);

	if (value !== null && value !== '') {
		next.set(name, value);
	}

	return next;
}

// The address is the person's to edit: anything that is not a known kind means no kind.
function toItemType(value: string | null): ItemType | null {
	const parsed = itemTypeSchema.safeParse(value);

	return parsed.success ? parsed.data : null;
}
