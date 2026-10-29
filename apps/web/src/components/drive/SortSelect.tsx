import { useId, type ChangeEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { SortDirection, SortField } from '@archeion/shared';

import { useViewMode } from '@/components/layout/viewMode';
import { isSameOrder } from '@/domain/childrenOrder';

type SortOption = {
	readonly field: SortField;
	readonly direction: SortDirection;
};

const SORT_OPTIONS: ReadonlyArray<SortOption> = [
	{ field: 'name', direction: 'asc' },
	{ field: 'name', direction: 'desc' },
	{ field: 'modified', direction: 'desc' },
	{ field: 'modified', direction: 'asc' },
	{ field: 'size', direction: 'desc' },
	{ field: 'size', direction: 'asc' },
];

/**
 * The order of a folder, for the list and the grid alike; the list's column headers change the
 * same order.
 */
export default function SortSelect(): ReactElement {
	const { t } = useTranslation();
	const { order, setOrder } = useViewMode();
	const selectId = useId();

	function handleChange(event: ChangeEvent<HTMLSelectElement>): void {
		const picked = SORT_OPTIONS[Number(event.target.value)];

		if (picked === undefined) {
			return;
		}

		setOrder(picked);
	}

	const selectedIndex = SORT_OPTIONS.findIndex((option) => isSameOrder(option, order));

	return (
		<div className="sort-select">
			<label htmlFor={selectId}>{t('sorting.label')}</label>
			<select id={selectId} value={selectedIndex} onChange={handleChange}>
				{SORT_OPTIONS.map((option, index) => (
					<option key={`${option.field}-${option.direction}`} value={index}>
						{t(`sorting.options.${option.field}.${option.direction}`)}
					</option>
				))}
			</select>
		</div>
	);
}
