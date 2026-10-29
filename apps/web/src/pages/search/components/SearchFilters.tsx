import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { SearchType } from '@archeion/shared';

import type { ModifiedPeriod } from '../searchFilters';

type SearchFiltersProps = {
	readonly type: SearchType | null;
	readonly period: ModifiedPeriod | null;
	readonly onTypeChange: (type: SearchType | null) => void;
	readonly onPeriodChange: (period: ModifiedPeriod | null) => void;
};

type ChipGroupProps<TValue extends string> = {
	readonly label: string;
	readonly options: ReadonlyArray<{ readonly value: TValue | null; readonly label: string }>;
	readonly selected: TValue | null;
	readonly onChange: (value: TValue | null) => void;
};

const TYPES: ReadonlyArray<SearchType> = ['folder', 'image', 'document', 'spreadsheet', 'presentation', 'archive'];
const PERIODS: ReadonlyArray<ModifiedPeriod> = ['week', 'month', 'year'];

/**
 * Narrows a search, as chips under its heading: one kind of item, and how recently it changed.
 * Each chip is a toggle (aria-pressed); "Any" clears its group.
 */
export default function SearchFilters({ type, period, onTypeChange, onPeriodChange }: SearchFiltersProps): ReactElement {
	const { t } = useTranslation();
	const anyOption = { value: null, label: t('search.filters.any') };

	return (
		<div className="search-filters">
			<ChipGroup
				label={t('search.filters.type')}
				options={[anyOption, ...TYPES.map((value) => ({ value, label: t(`search.filters.types.${value}`) }))]}
				selected={type}
				onChange={onTypeChange}
			/>
			<ChipGroup
				label={t('search.filters.modified')}
				options={[anyOption, ...PERIODS.map((value) => ({ value, label: t(`search.filters.periods.${value}`) }))]}
				selected={period}
				onChange={onPeriodChange}
			/>
		</div>
	);
}

function ChipGroup<TValue extends string>({ label, options, selected, onChange }: ChipGroupProps<TValue>): ReactElement {
	return (
		<div className="chip-group" role="group" aria-label={label}>
			<span className="chip-label" aria-hidden="true">
				{label}
			</span>
			{options.map((option) => (
				<button
					key={option.value ?? 'any'}
					type="button"
					className="chip"
					aria-pressed={option.value === selected}
					onClick={() => onChange(option.value)}
				>
					{option.label}
				</button>
			))}
		</div>
	);
}
