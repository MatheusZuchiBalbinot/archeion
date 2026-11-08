import { ArrowUpDown, ListFilter } from 'lucide-react';
import { useId, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { MAX_SEARCH_LENGTH, trashSortSchema, type TrashSort } from '@archeion/shared';

import FilterBar from '@/components/ui/filterBar/FilterBar';
import Select, { type SelectOption } from '@/components/ui/select/Select';
import { ICON_SIZE } from '@/constants/archeion';
import filterFieldStyles from '@/styles/modules/filterField.module.css';

type TrashFilterBarProps = {
	readonly text: string;
	readonly onChange: (text: string) => void;
	readonly sort: TrashSort;
	readonly onSortChange: (sort: TrashSort) => void;
};

// Part of a name, to find one item among many in the trash; the server filters every page.
export default function TrashFilterBar({ text, onChange, sort, onSortChange }: TrashFilterBarProps): ReactElement {
	const { t } = useTranslation();
	const inputId = useId();
	const sortLabelId = useId();
	const sortOptions: ReadonlyArray<SelectOption<TrashSort>> = trashSortSchema.options.map((value) => ({ value, label: t(`trash.sorts.${value}`) }));
	const sortLeading = (
		<>
			<ArrowUpDown size={ICON_SIZE.md} aria-hidden="true" />
			<span id={sortLabelId}>{t('trash.sortLabel')}</span>
		</>
	);

	return (
		<FilterBar onClear={null}>
			<div className="filter-field">
				<label htmlFor={inputId} className={filterFieldStyles.filterFieldLabel}>
					<ListFilter size={ICON_SIZE.md} aria-hidden="true" />
					<span>{t('folders.filter.label')}</span>
				</label>
				<input
					id={inputId}
					type="search"
					value={text}
					maxLength={MAX_SEARCH_LENGTH}
					autoComplete="off"
					onChange={(event) => onChange(event.target.value)}
				/>
			</div>
			<Select labelId={sortLabelId} value={sort} options={sortOptions} onChange={onSortChange} leading={sortLeading} variant="toolbar" />
		</FilterBar>
	);
}
