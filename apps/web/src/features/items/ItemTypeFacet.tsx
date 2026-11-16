import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { itemTypeSchema, type ItemType, type ItemTypeCounts } from '@archeion/shared';

import FacetSelect from '@/components/ui/FacetSelect';
import type { SelectOption } from '@/components/ui/select/Select';

type ItemTypeFacetProps = {
	readonly value: ItemType | null;
	// How many items of each kind the list holds, or null while they are on their way.
	readonly counts: ItemTypeCounts['counts'] | null;
	readonly onChange: (type: ItemType | null) => void;
};

const TYPES: ReadonlyArray<ItemType> = itemTypeSchema.options;

/**
 * The kind of item a list is narrowed to, each kind with how many the list holds ("Documents 12").
 * A kind the list has none of is left out, unless it is the one picked; while the counts load,
 * every kind shows without a number.
 */
export default function ItemTypeFacet({ value, counts, onChange }: ItemTypeFacetProps): ReactElement {
	const { t } = useTranslation();

	function optionOf(type: ItemType): SelectOption<ItemType> {
		const label = t(`search.filters.types.${type}`);

		return { value: type, label: counts === null ? label : t('search.filters.typeCount', { type: label, n: counts[type] }) };
	}

	function isOffered(type: ItemType): boolean {
		return counts === null || counts[type] > 0 || type === value;
	}

	return (
		<FacetSelect
			label={t('search.filters.type')}
			value={value}
			options={TYPES.filter(isOffered).map(optionOf)}
			anyLabel={t('search.filters.anyType')}
			onChange={onChange}
		/>
	);
}
