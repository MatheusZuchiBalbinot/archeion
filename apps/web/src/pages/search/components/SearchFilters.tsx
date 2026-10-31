import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { SearchType, SizeRange } from '@archeion/shared';

import ChipGroup from '@/components/ui/ChipGroup';

import type { ModifiedPeriod } from '../searchFilters';

type SearchFiltersProps = {
	readonly type: SearchType | null;
	readonly period: ModifiedPeriod | null;
	readonly onTypeChange: (type: SearchType | null) => void;
	readonly onPeriodChange: (period: ModifiedPeriod | null) => void;
	readonly size: SizeRange | null;
	readonly onSizeChange: (size: SizeRange | null) => void;
};

const TYPES: ReadonlyArray<SearchType> = ['folder', 'image', 'document', 'spreadsheet', 'presentation', 'archive'];
const PERIODS: ReadonlyArray<ModifiedPeriod> = ['week', 'month', 'year'];
const SIZES: ReadonlyArray<SizeRange> = ['small', 'medium', 'large'];

/**
 * Narrows a search, as chips under its heading: one kind of item, how recently it changed, and
 * how large a file is.
 * Each chip is a toggle (aria-pressed); "Any" clears its group.
 */
export default function SearchFilters({ type, period, size, onTypeChange, onPeriodChange, onSizeChange }: SearchFiltersProps): ReactElement {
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
			<ChipGroup
				label={t('search.filters.size')}
				options={[anyOption, ...SIZES.map((value) => ({ value, label: t(`search.filters.sizes.${value}`) }))]}
				selected={size}
				onChange={onSizeChange}
			/>
		</div>
	);
}
