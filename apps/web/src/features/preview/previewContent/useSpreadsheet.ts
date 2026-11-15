import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { dateTimeFormat, localeOf } from '@/lib/locale';

import { sheetTablesOf, type CellFormat, type SheetCell, type SheetTable } from '../domain/spreadsheet/spreadsheet';
import { expandedSizeOf } from '../domain/zipSize/zipSize';
import { importReader } from '../importReader';

// 'unavailable': the reader itself did not load, which says nothing about the file.
export type Spreadsheet =
	{ status: 'loading' } | { status: 'damaged' } | { status: 'unavailable' } | { status: 'ready'; sheets: ReadonlyArray<SheetTable> };

// A look at each sheet, not the whole workbook.
const SHEET_PREVIEW_ROWS = 300;
// What the workbook may take once unpacked: past this it is more likely a zip bomb than a sheet.
const MAX_EXPANDED_BYTES = 200_000_000;

/**
 * The workbook in these bytes, read by read-excel-file (loaded the first time a .xlsx opens) into
 * tables for the sheet view. A file that is not a workbook, or would unpack to far more than any
 * sheet needs, comes out as 'damaged'.
 */
export function useSpreadsheet(bytes: Uint8Array): Spreadsheet {
	const { t, i18n } = useTranslation();
	const locale = localeOf(i18n);
	const [state, setState] = useState<Spreadsheet>({ status: 'loading' });

	useEffect(() => {
		let isCurrent = true;
		const format: CellFormat = {
			number: (value) => new Intl.NumberFormat(locale, { maximumFractionDigits: 10 }).format(value),
			date: (value) => dateTimeFormat(locale, { dateStyle: 'short', timeZone: 'UTC' }).format(value),
			boolean: (value) => t(value ? 'preview.true' : 'preview.false'),
		};

		async function read(): Promise<void> {
			const expanded = expandedSizeOf(bytes);
			const isUnreadable = expanded === null || expanded > MAX_EXPANDED_BYTES;

			if (isUnreadable) {
				setState({ status: 'damaged' });

				return;
			}

			const reader = await importReader(() => import('read-excel-file/browser'));

			if (reader === null) {
				if (isCurrent) {
					setState({ status: 'unavailable' });
				}

				return;
			}

			try {
				const workbook = await reader.default(bytes.slice().buffer);
				const sheets = workbook.map(({ sheet, data }) => ({ name: sheet, rows: data.map((row) => row.map(toSheetCell)) }));

				if (isCurrent) {
					setState({ status: 'ready', sheets: sheetTablesOf(sheets, SHEET_PREVIEW_ROWS, format) });
				}
			} catch {
				if (isCurrent) {
					setState({ status: 'damaged' });
				}
			}
		}

		void read();

		return () => {
			isCurrent = false;
		};
	}, [bytes, locale, t]);

	return state;
}

// The library types a date cell as the Date constructor, but hands Date instances: each value is
// checked for what it is rather than trusted.
function toSheetCell(value: unknown): SheetCell {
	const isPlainValue = typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean';

	if (isPlainValue || value instanceof Date) {
		return value;
	}

	return null;
}
