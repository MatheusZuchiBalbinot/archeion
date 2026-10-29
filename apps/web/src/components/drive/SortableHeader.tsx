import { ArrowDown, ArrowUp } from 'lucide-react';
import type { ReactElement } from 'react';

import type { SortField } from '@archeion/shared';

import type { ChildrenOrder } from '@/domain/childrenOrder';

// A table that sorts: the order on screen and what to do when a header is picked.
export type TableSorting = {
	readonly order: ChildrenOrder;
	readonly onSort: (field: SortField) => void;
};

type SortableHeaderProps = {
	readonly field: SortField;
	readonly label: string;
	readonly sorting: TableSorting | null;
	readonly className?: string;
};

const ARROW_SIZE = 14;

/**
 * A column header that is also the button that sorts by it. `aria-sort` says which column orders
 * the table, and which way, without extra words.
 */
export default function SortableHeader({ field, label, sorting, className }: SortableHeaderProps): ReactElement {
	if (sorting === null) {
		return (
			<th scope="col" className={className}>
				{label}
			</th>
		);
	}

	const isSorted = sorting.order.field === field;
	const Arrow = sorting.order.direction === 'asc' ? ArrowUp : ArrowDown;

	return (
		<th scope="col" className={className} aria-sort={isSorted ? ariaSortOf(sorting.order) : undefined}>
			<button type="button" className="sort-button" data-sorted={isSorted ? '' : undefined} onClick={() => sorting.onSort(field)}>
				{label}
				{isSorted && <Arrow size={ARROW_SIZE} aria-hidden="true" />}
			</button>
		</th>
	);
}

function ariaSortOf(order: ChildrenOrder): 'ascending' | 'descending' {
	return order.direction === 'asc' ? 'ascending' : 'descending';
}
