import { ArrowUpDown } from 'lucide-react';
import { useId, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { SortDirection, SortField } from '@archeion/shared';

import Select, { type SelectOption } from '@/components/ui/Select/Select';
import { useViewMode } from '@/components/viewMode/viewMode/viewMode';

type SortKey = `${SortField}:${SortDirection}`;

type SortOption = {
	readonly key: SortKey;
	readonly field: SortField;
	readonly direction: SortDirection;
};

const ICON_SIZE = 14;

const SORT_OPTIONS: ReadonlyArray<SortOption> = [
	{ key: 'name:asc', field: 'name', direction: 'asc' },
	{ key: 'name:desc', field: 'name', direction: 'desc' },
	{ key: 'modified:desc', field: 'modified', direction: 'desc' },
	{ key: 'modified:asc', field: 'modified', direction: 'asc' },
	{ key: 'size:desc', field: 'size', direction: 'desc' },
	{ key: 'size:asc', field: 'size', direction: 'asc' },
];

/**
 * The order of a folder, for the list and the grid alike; the list's column headers change the
 * same order.
 */
export default function SortSelect(): ReactElement {
	const { t } = useTranslation();
	const { order, setOrder } = useViewMode();
	const labelId = useId();
	const options: ReadonlyArray<SelectOption<SortKey>> = SORT_OPTIONS.map((option) => ({
		value: option.key,
		label: t(`sorting.options.${option.field}.${option.direction}`),
	}));

	function handleChange(key: SortKey): void {
		const picked = SORT_OPTIONS.find((option) => option.key === key);

		if (picked === undefined) {
			return;
		}

		setOrder(picked);
	}

	const leading = (
		<>
			<ArrowUpDown size={ICON_SIZE} aria-hidden="true" />
			<span id={labelId}>{t('sorting.label')}</span>
		</>
	);

	return (
		<Select
			labelId={labelId}
			value={`${order.field}:${order.direction}`}
			options={options}
			onChange={handleChange}
			leading={leading}
			variant="toolbar"
		/>
	);
}
