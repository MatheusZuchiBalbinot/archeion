import type { ReactElement, ReactNode } from 'react';

import { STATUS } from '@/constants/archeion';

import InlineStatus, { type PendingState } from './InlineStatus';

// The shape of a query's state on screen (`queryStateOf`), for a page of items.
type ListState<TItem> = PendingState | { status: 'ready'; data: { readonly items: ReadonlyArray<TItem> } };

type QueryListProps<TItem> = {
	readonly state: ListState<TItem>;
	readonly empty: ReactNode;
	readonly children: (items: ReadonlyArray<TItem>) => ReactNode;
};

/**
 * A list in a small section (a panel, a dialog): loading or failed as an `InlineStatus`, `empty`
 * when nothing came, and the items once there are some.
 */
export default function QueryList<TItem>({ state, empty, children }: QueryListProps<TItem>): ReactElement {
	if (state.status !== STATUS.ready) {
		return <InlineStatus state={state} />;
	}

	if (state.data.items.length === 0) {
		return <>{empty}</>;
	}

	return <>{children(state.data.items)}</>;
}
