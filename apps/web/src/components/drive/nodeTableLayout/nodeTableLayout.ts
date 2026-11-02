import { useTranslation } from 'react-i18next';

import type { ExtraColumn } from '@/components/nodes/driveItem/driveItem';
import type { Selection } from '@/components/selection/useSelection/useSelection';
import { useNow } from '@/hooks/useNow';

export type RowFormat = {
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

// The clock and the date formats every row of a table shares.
export function useRowFormat(): RowFormat {
	const { i18n } = useTranslation();
	const locale = i18n.resolvedLanguage ?? i18n.language;
	const fullDateFormat = new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeStyle: 'short' });
	const shortDateFormat = new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short' });
	const now = useNow();

	return { now, fullDateFormat, shortDateFormat };
}
