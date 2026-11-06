import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { SORT_DIRECTION, type SortField } from '@archeion/shared';

import { ICON_SIZE } from '@/constants/archeion';
import type { ChildrenOrder } from '@/domain/folders/childrenOrder';

import styles from './SortableHeader.module.css';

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

/**
 * `aria-sort` says which column orders the table, and which way, without extra words.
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
			<button
				type="button"
				className={styles.sortButton}
				data-sorted={isSorted ? '' : undefined}
				data-tooltip={hint}
				onClick={() => sorting.onSort(field)}
			>
				{label}
				<SortArrow isSorted={isSorted} order={sorting.order} />
			</button>
		</th>
	);
}

// Both arrows on a column that could sort, the one direction on the column that does.
function SortArrow({ isSorted, order }: SortArrowProps): ReactElement {
	if (!isSorted) {
		return <ArrowUpDown size={ICON_SIZE.sm} aria-hidden="true" />;
	}

	if (order.direction === SORT_DIRECTION.asc) {
		return <ArrowUp size={ICON_SIZE.sm} aria-hidden="true" />;
	}

	return <ArrowDown size={ICON_SIZE.sm} aria-hidden="true" />;
}

function ariaSortOf(order: ChildrenOrder): 'ascending' | 'descending' {
	return order.direction === SORT_DIRECTION.asc ? 'ascending' : 'descending';
}
