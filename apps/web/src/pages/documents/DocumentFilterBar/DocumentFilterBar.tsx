import { ArrowUpDown, CalendarDays, Coins, X } from 'lucide-react';
import { useId, type ChangeEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { documentKindSchema, documentSortSchema, type DocumentKind, type DocumentSort } from '@archeion/shared';

import FacetSelect from '@/components/ui/FacetSelect/FacetSelect';
import Select, { type SelectOption } from '@/components/ui/Select/Select';
import { cx } from '@/lib/cx';

import styles from './DocumentFilterBar.module.css';

export type DocumentFilterInput = {
	readonly sort: DocumentSort;
	readonly kind: DocumentKind | null;
	readonly month: string;
	// As typed, in units: the page turns it into cents once typing pauses.
	readonly minAmount: string;
};

type DocumentFilterBarProps = {
	readonly input: DocumentFilterInput;
	readonly onChange: (input: DocumentFilterInput) => void;
};

const ICON_SIZE = 16;
const CLEAR_ICON_SIZE = 14;

// The kind, the month, a least amount and the order of the documents, with "Clear" while any filters.
export default function DocumentFilterBar({ input, onChange }: DocumentFilterBarProps): ReactElement {
	const { t } = useTranslation();
	const monthId = useId();
	const amountId = useId();
	const sortLabelId = useId();
	const kindOptions: ReadonlyArray<SelectOption<DocumentKind>> = documentKindSchema.options.map((kind) => ({
		value: kind,
		label: t(`documents.kinds.${kind}`),
	}));
	const sortOptions: ReadonlyArray<SelectOption<DocumentSort>> = documentSortSchema.options.map((sort) => ({
		value: sort,
		label: t(`documents.sorts.${sort}`),
	}));
	const isFiltering = input.kind !== null || input.month !== '' || input.minAmount !== '';

	function handleMonthChange(event: ChangeEvent<HTMLInputElement>): void {
		onChange({ ...input, month: event.target.value });
	}

	function handleAmountChange(event: ChangeEvent<HTMLInputElement>): void {
		onChange({ ...input, minAmount: event.target.value });
	}

	// Every filter off; the order stays.
	function handleClear(): void {
		onChange({ sort: input.sort, kind: null, month: '', minAmount: '' });
	}

	const sortLeading = (
		<>
			<ArrowUpDown size={ICON_SIZE} aria-hidden="true" />
			<span id={sortLabelId}>{t('documents.filters.sort')}</span>
		</>
	);

	return (
		<div className="filter-bar">
			<FacetSelect
				label={t('documents.filters.kind')}
				value={input.kind}
				options={kindOptions}
				anyLabel={t('documents.filters.anyKind')}
				onChange={(kind) => onChange({ ...input, kind })}
			/>
			<div className={cx('filter-field', styles.filterFieldSmall)}>
				<label htmlFor={monthId} className="filter-field-label">
					<CalendarDays size={ICON_SIZE} aria-hidden="true" />
					<span>{t('documents.filters.month')}</span>
				</label>
				<input id={monthId} type="month" value={input.month} onChange={handleMonthChange} />
			</div>
			<div className={cx('filter-field', styles.filterFieldSmall)}>
				<label htmlFor={amountId} className="filter-field-label">
					<Coins size={ICON_SIZE} aria-hidden="true" />
					<span>{t('documents.filters.minAmount')}</span>
				</label>
				<input id={amountId} type="text" inputMode="decimal" autoComplete="off" value={input.minAmount} onChange={handleAmountChange} />
			</div>
			<Select
				labelId={sortLabelId}
				value={input.sort}
				options={sortOptions}
				onChange={(sort) => onChange({ ...input, sort })}
				leading={sortLeading}
				variant="toolbar"
			/>
			{isFiltering && (
				<button type="button" className="button button-quiet button-small filter-clear" onClick={handleClear}>
					{t('folders.filter.clear')}
					<X size={CLEAR_ICON_SIZE} aria-hidden="true" />
				</button>
			)}
		</div>
	);
}
