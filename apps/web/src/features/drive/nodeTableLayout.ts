import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';

import type { ExtraColumn } from '@/features/items/driveItem';
import type { Selection } from '@/features/selection/useSelection';
import { useNow } from '@/hooks/useNow';
import { dateTimeFormat, localeOf } from '@/lib/locale';

export type RowFormat = {
	// The list asks for the language once and its rows share it: a hook per row costs the first render of a long list.
	readonly t: TFunction;
	readonly locale: string;
	readonly now: Date;
	readonly fullDateFormat: Intl.DateTimeFormat;
	// For a cell that would otherwise squeeze the name column: the full date goes in its title.
	readonly shortDateFormat: Intl.DateTimeFormat;
};

// The table's own header row, counted in a virtual table's row numbers.
export const HEADER_ROWS = 1;
// Name, size, date and actions are always there.
const FIXED_COLUMNS = 4;

// The columns a row spans: the fixed ones, the extras, and the selection box.
export function columnCountOf(extraColumns: ReadonlyArray<ExtraColumn>, selection: Selection | null): number {
	return FIXED_COLUMNS + extraColumns.length + (selection === null ? 0 : 1);
}

// The words, the clock and the date formats every row of a list shares.
export function useRowFormat(): RowFormat {
	const { t, i18n } = useTranslation();
	const locale = localeOf(i18n);
	const fullDateFormat = dateTimeFormat(locale, { dateStyle: 'long', timeStyle: 'short' });
	const shortDateFormat = dateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short' });
	const now = useNow();

	return { t, locale, now, fullDateFormat, shortDateFormat };
}
