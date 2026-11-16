import { useQuery } from '@tanstack/react-query';
import type { ReactElement } from 'react';

import { viewTypesQuery, type TypedView } from '@/api/drive/viewsApi';
import FilterBar from '@/components/ui/filterBar/FilterBar';
import ItemTypeFacet from '@/features/items/ItemTypeFacet';

import type { ViewType } from './useViewType';

type ViewTypeFilterBarProps = {
	readonly view: TypedView;
	readonly viewType: ViewType;
};

/**
 * Left out of a view that holds nothing, where there is nothing to narrow.
 */
export default function ViewTypeFilterBar({ view, viewType }: ViewTypeFilterBarProps): ReactElement | null {
	const { data } = useQuery(viewTypesQuery(view));
	const counts = data?.ok === true ? data.data.counts : null;
	const isEmptyView = counts !== null && Object.values(counts).every((count) => count === 0);

	if (isEmptyView && viewType.type === null) {
		return null;
	}

	return (
		<FilterBar onClear={viewType.type === null ? null : () => viewType.setType(null)}>
			<ItemTypeFacet value={viewType.type} counts={counts} onChange={viewType.setType} />
		</FilterBar>
	);
}
