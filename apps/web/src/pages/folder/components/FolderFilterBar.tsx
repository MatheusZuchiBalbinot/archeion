import { ListFilter } from 'lucide-react';
import { useId, type ChangeEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { MAX_FILTER_LENGTH, type ItemType } from '@archeion/shared';

import ChipGroup from '@/components/ui/ChipGroup';

import type { FolderFilter } from '../hooks/useFolderFilter';

type FolderFilterBarProps = {
	readonly folderFilter: FolderFilter;
};

const ICON_SIZE = 16;
const TYPES: ReadonlyArray<ItemType> = ['folder', 'image', 'document', 'spreadsheet', 'presentation', 'archive'];

/**
 * Narrows the open folder by part of the name and by kind of item. The server filters, so the
 * filter holds across every page of a long folder.
 */
export default function FolderFilterBar({ folderFilter }: FolderFilterBarProps): ReactElement {
	const { t } = useTranslation();
	const inputId = useId();
	const anyOption = { value: null, label: t('search.filters.any') };

	function handleChange(event: ChangeEvent<HTMLInputElement>): void {
		folderFilter.setText(event.target.value);
	}

	return (
		<div className="folder-filter">
			<div className="filter-field">
				<label htmlFor={inputId} className="filter-field-label">
					<ListFilter size={ICON_SIZE} aria-hidden="true" />
					<span>{t('folders.filter.label')}</span>
				</label>
				<input id={inputId} type="search" value={folderFilter.text} maxLength={MAX_FILTER_LENGTH} autoComplete="off" onChange={handleChange} />
			</div>
			<ChipGroup
				label={t('search.filters.type')}
				options={[anyOption, ...TYPES.map((value) => ({ value, label: t(`search.filters.types.${value}`) }))]}
				selected={folderFilter.type}
				onChange={folderFilter.setType}
			/>
		</div>
	);
}
