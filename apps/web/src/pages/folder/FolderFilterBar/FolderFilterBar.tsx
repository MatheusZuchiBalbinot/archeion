import { ListFilter } from 'lucide-react';
import { useId, type ChangeEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { MAX_FILTER_LENGTH, type ItemType } from '@archeion/shared';

import FacetSelect from '@/components/ui/FacetSelect/FacetSelect';
import FilterBar from '@/components/ui/FilterBar/FilterBar';

import type { FolderFilter } from '../useFolderFilter/useFolderFilter';

type FolderFilterBarProps = {
	readonly folderFilter: FolderFilter;
};

const ICON_SIZE = 16;
const TYPES: ReadonlyArray<ItemType> = ['folder', 'image', 'document', 'spreadsheet', 'presentation', 'archive'];

/**
 * The server filters, so the filter holds across every page of a long folder.
 */
export default function FolderFilterBar({ folderFilter }: FolderFilterBarProps): ReactElement {
	const { t } = useTranslation();
	const inputId = useId();
	const typeOptions = TYPES.map((value) => ({ value, label: t(`search.filters.types.${value}`) }));
	const isFiltering = folderFilter.text.trim() !== '' || folderFilter.type !== null;

	function handleChange(event: ChangeEvent<HTMLInputElement>): void {
		folderFilter.setText(event.target.value);
	}

	return (
		<FilterBar onClear={isFiltering ? folderFilter.clear : null}>
			<div className="filter-field">
				<label htmlFor={inputId} className="filter-field-label">
					<ListFilter size={ICON_SIZE} aria-hidden="true" />
					<span>{t('folders.filter.label')}</span>
				</label>
				<input id={inputId} type="search" value={folderFilter.text} maxLength={MAX_FILTER_LENGTH} autoComplete="off" onChange={handleChange} />
			</div>
			<FacetSelect
				label={t('search.filters.type')}
				value={folderFilter.type}
				options={typeOptions}
				anyLabel={t('search.filters.anyType')}
				onChange={folderFilter.setType}
			/>
		</FilterBar>
	);
}
