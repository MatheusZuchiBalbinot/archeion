import { useQuery } from '@tanstack/react-query';
import { ArrowUpDown, ListFilter } from 'lucide-react';
import { useId, type ChangeEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { MAX_SEARCH_LENGTH, trashSortSchema, type TrashSort } from '@archeion/shared';

import { trashTypesQuery } from '@/api/drive/trashApi';
import FilterBar from '@/components/ui/filterBar/FilterBar';
import Select, { type SelectOption } from '@/components/ui/select/Select';
import { ICON_SIZE } from '@/constants/archeion';
import ItemTypeFacet from '@/features/items/ItemTypeFacet';
import filterFieldStyles from '@/styles/modules/filterField.module.css';

import type { TrashFilterState } from './useTrashFilters';

type TrashFilterBarProps = {
	readonly filters: TrashFilterState;
};

// Part of a name and the kind of what was trashed, to find one item among many; the server filters
// every page, and counts the kinds under the name typed.
export default function TrashFilterBar({ filters }: TrashFilterBarProps): ReactElement {
	const { t } = useTranslation();
	const inputId = useId();
	const sortLabelId = useId();
	const { data } = useQuery(trashTypesQuery(filters.applied.text));
	const sortOptions: ReadonlyArray<SelectOption<TrashSort>> = trashSortSchema.options.map((value) => ({ value, label: t(`trash.sorts.${value}`) }));
	const sortLeading = (
		<>
			<ArrowUpDown size={ICON_SIZE.md} aria-hidden="true" />
			<span id={sortLabelId}>{t('trash.sortLabel')}</span>
		</>
	);

	function handleChange(event: ChangeEvent<HTMLInputElement>): void {
		filters.setText(event.target.value);
	}

	return (
		<FilterBar onClear={filters.isFiltering ? filters.clear : null}>
			<div className="filter-field">
				<label htmlFor={inputId} className={filterFieldStyles.filterFieldLabel}>
					<ListFilter size={ICON_SIZE.md} aria-hidden="true" />
					<span>{t('folders.filter.label')}</span>
				</label>
				<input id={inputId} type="search" value={filters.typedText} maxLength={MAX_SEARCH_LENGTH} autoComplete="off" onChange={handleChange} />
			</div>
			<ItemTypeFacet value={filters.applied.type} counts={data?.ok === true ? data.data.counts : null} onChange={filters.setType} />
			<Select
				labelId={sortLabelId}
				value={filters.applied.sort}
				options={sortOptions}
				onChange={filters.setSort}
				leading={sortLeading}
				variant="toolbar"
			/>
		</FilterBar>
	);
}
