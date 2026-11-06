import { ListFilter } from 'lucide-react';
import { useId, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { MAX_SEARCH_LENGTH } from '@archeion/shared';

import FilterBar from '@/components/ui/filterBar/FilterBar';
import { ICON_SIZE } from '@/constants/archeion';
import filterFieldStyles from '@/styles/modules/filterField.module.css';

type TrashFilterBarProps = {
	readonly text: string;
	readonly onChange: (text: string) => void;
};

// Part of a name, to find one item among many in the trash; the server filters every page.
export default function TrashFilterBar({ text, onChange }: TrashFilterBarProps): ReactElement {
	const { t } = useTranslation();
	const inputId = useId();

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
		</FilterBar>
	);
}
