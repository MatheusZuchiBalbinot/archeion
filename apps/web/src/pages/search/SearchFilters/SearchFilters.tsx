import { X } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { SearchType, SizeRange } from '@archeion/shared';

import FacetSelect from '@/components/ui/FacetSelect/FacetSelect';

import type { ModifiedPeriod } from '../searchFilters/searchFilters';

type SearchFiltersProps = {
	readonly type: SearchType | null;
	readonly period: ModifiedPeriod | null;
	readonly onTypeChange: (type: SearchType | null) => void;
	readonly onPeriodChange: (period: ModifiedPeriod | null) => void;
	readonly size: SizeRange | null;
	readonly onSizeChange: (size: SizeRange | null) => void;
	readonly onClear: () => void;
};

const TYPES: ReadonlyArray<SearchType> = ['folder', 'image', 'document', 'spreadsheet', 'presentation', 'archive'];
const PERIODS: ReadonlyArray<ModifiedPeriod> = ['week', 'month', 'year'];
const SIZES: ReadonlyArray<SizeRange> = ['small', 'medium', 'large'];
const CLEAR_ICON_SIZE = 14;

/**
 * Narrows a search in one slim bar of facet buttons: one kind of item, how recently it changed, and
 * how large a file is, with "Clear" while any of them filters.
 */
export default function SearchFilters({ type, period, size, onTypeChange, onPeriodChange, onSizeChange, onClear }: SearchFiltersProps): ReactElement {
	const { t } = useTranslation();
	const isFiltering = type !== null || period !== null || size !== null;

	return (
		<div className="filter-bar search-filters">
			<FacetSelect
				label={t('search.filters.type')}
				value={type}
				options={TYPES.map((value) => ({ value, label: t(`search.filters.types.${value}`) }))}
				anyLabel={t('search.filters.anyType')}
				onChange={onTypeChange}
			/>
			<FacetSelect
				label={t('search.filters.modified')}
				value={period}
				options={PERIODS.map((value) => ({ value, label: t(`search.filters.periods.${value}`) }))}
				anyLabel={t('search.filters.anyTime')}
				onChange={onPeriodChange}
			/>
			<FacetSelect
				label={t('search.filters.size')}
				value={size}
				options={SIZES.map((value) => ({ value, label: t(`search.filters.sizes.${value}`) }))}
				anyLabel={t('search.filters.anySize')}
				onChange={onSizeChange}
			/>
			{isFiltering && (
				<button type="button" className="button button-quiet button-small filter-clear" onClick={onClear}>
					{t('folders.filter.clear')}
					<X size={CLEAR_ICON_SIZE} aria-hidden="true" />
				</button>
			)}
		</div>
	);
}
