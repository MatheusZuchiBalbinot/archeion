import { createContext, useContext } from 'react';

import type { NodeActions } from './nodeActions';

// Given by the page that lists the items, so the rows, cards and menus below it reach the actions
// without each component in between passing them on.
export const NodeActionsContext = createContext<NodeActions | null>(null);

/**
 * What can be done to an item on this page.
 */
export function useItemActions(): NodeActions {
	const actions = useContext(NodeActionsContext);

	if (actions === null) {
		throw new Error('useItemActions must be used inside a NodeActionsContext');
	}

	return actions;
}
