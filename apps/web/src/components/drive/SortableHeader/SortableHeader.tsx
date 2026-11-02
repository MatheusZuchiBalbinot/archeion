import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { SortField } from '@archeion/shared';

import type { ChildrenOrder } from '@/domain/folders/childrenOrder';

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

type SortArrowProps = {
	readonly isSorted: boolean;
	readonly order: ChildrenOrder;
};

const ARROW_SIZE = 14;

/**
 * A column header that is also the button that sorts by it. It looks like one: an arrow pair on every
 * sortable column, the column in use lit with its direction, and a tooltip that says what a click
 * does. `aria-sort` says which column orders the table, and which way, without extra words.
 */
export default function SortableHeader({ field, label, sorting, className }: SortableHeaderProps): ReactElement {
	const { t } = useTranslation();

	if (sorting === null) {
		return (
			<th scope="col" className={className}>
				{label}
			</th>
		);
	}

	const isSorted = sorting.order.field === field;
	const hint = isSorted ? t('sorting.reverseHint') : t('sorting.sortByHint', { column: label });

	return (
		<th scope="col" className={className} aria-sort={isSorted ? ariaSortOf(sorting.order) : undefined}>
			<button type="button" className="sort-button" data-sorted={isSorted ? '' : undefined} data-tooltip={hint} onClick={() => sorting.onSort(field)}>
				{label}
				<SortArrow isSorted={isSorted} order={sorting.order} />
			</button>
		</th>
	);
}

// Both arrows on a column that could sort, the one direction on the column that does.
function SortArrow({ isSorted, order }: SortArrowProps): ReactElement {
	if (!isSorted) {
		return <ArrowUpDown size={ARROW_SIZE} aria-hidden="true" />;
	}

	if (order.direction === 'asc') {
		return <ArrowUp size={ARROW_SIZE} aria-hidden="true" />;
	}

	return <ArrowDown size={ARROW_SIZE} aria-hidden="true" />;
}

function ariaSortOf(order: ChildrenOrder): 'ascending' | 'descending' {
	return order.direction === 'asc' ? 'ascending' : 'descending';
}
