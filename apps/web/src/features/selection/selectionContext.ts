import { createContext, useContext } from 'react';

import type { Selection } from './useSelection';

// Given by each list of items (a section, a group of duplicates can have its own), so its rows and
// cards reach it without the table or the grid in between passing it on. None outside a list.
export const SelectionContext = createContext<Selection | null>(null);

/**
 * The selection of the list the item is in, or null where items cannot be selected.
 */
export function useListSelection(): Selection | null {
	return useContext(SelectionContext);
}
