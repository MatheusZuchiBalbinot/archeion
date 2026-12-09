import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import {
	SEARCH_SCOPE,
	searchTypeSchema,
	sizeRangeSchema,
	type NodeId,
	type SearchType,
	type SizeRange,
} from '@archeion/shared';

import type { SearchPlace } from '@/api/drive/viewsApi';
import FacetSelect from '@/components/ui/FacetSelect';
import FilterBar from '@/components/ui/filterBar/FilterBar';
import type { SelectOption } from '@/components/ui/select/Select';
import { STATUS } from '@/constants/archeion';
import { useFolderPath } from '@/features/items/data/useFolderPath';
import { displayNameOf } from '@/features/items/folders';
import { useSignedInUser } from '@/features/session/signedInUser';

import type { ModifiedPeriod, SearchPlaceChoice } from './searchFilters';

type SearchFiltersProps = {
	readonly place: SearchPlace;
	// The folder the search began in, offered as a place while it is in the address.
	readonly folderId: NodeId | null;
	readonly onPlaceChange: (place: SearchPlaceChoice | null) => void;
	readonly type: SearchType | null;
	readonly period: ModifiedPeriod | null;
	readonly onTypeChange: (type: SearchType | null) => void;
	readonly onPeriodChange: (period: ModifiedPeriod | null) => void;
	readonly size: SizeRange | null;
	readonly onSizeChange: (size: SizeRange | null) => void;
	readonly onClear: () => void;
};

const TYPES: ReadonlyArray<SearchType> = searchTypeSchema.options;
const PERIODS: ReadonlyArray<ModifiedPeriod> = ['week', 'month', 'year'];
const SIZES: ReadonlyArray<SizeRange> = sizeRangeSchema.options;

export default function SearchFilters({
	place,
	folderId,
	onPlaceChange,
	type,
	period,
	size,
	onTypeChange,
	onPeriodChange,
	onSizeChange,
	onClear,
}: SearchFiltersProps): ReactElement {
	const { t } = useTranslation();
	const isFiltering = type !== null || period !== null || size !== null;
	const folderName = useFolderName(folderId);
	const folderOptions: ReadonlyArray<SelectOption<SearchPlaceChoice>> =
		folderId === null
			? []
			: [{ value: SEARCH_SCOPE.folder, label: t('search.filters.places.folder', { name: folderName }) }];
	const placeOptions: ReadonlyArray<SelectOption<SearchPlaceChoice>> = [
		...folderOptions,
		{ value: SEARCH_SCOPE.shared, label: t('search.filters.places.shared') },
		{ value: SEARCH_SCOPE.starred, label: t('search.filters.places.starred') },
	];
	const placeValue = place.scope === SEARCH_SCOPE.everywhere ? null : place.scope;

	return (
		<FilterBar onClear={isFiltering ? onClear : null} className="search-filters">
			<FacetSelect
				label={t('search.filters.place')}
				value={placeValue}
				options={placeOptions}
				anyLabel={t('search.filters.everywhere')}
				onChange={onPlaceChange}
			/>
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
		</FilterBar>
	);
}

// The folder's name for its option; the root stands in while there is none, as a hook cannot wait.
function useFolderName(folderId: NodeId | null): string {
	const { t } = useTranslation();
	const { rootFolderId } = useSignedInUser();
	const path = useFolderPath(folderId ?? rootFolderId);

	return path.status === STATUS.ready ? displayNameOf(path.folder, t) : '';
}
