import type { CsvTable } from '../csv/csv';

export type SheetCell = string | number | boolean | Date | null;

export type SheetTable = {
	readonly name: string;
	readonly table: CsvTable;
};

// How a sheet's values read on screen, in the person's language.
export type CellFormat = {
	readonly number: (value: number) => string;
	readonly date: (value: Date) => string;
	readonly boolean: (value: boolean) => string;
};

/**
 * A workbook's sheets as tables for the sheet view: the first row as the header, up to `maxRows`
 * rows, every value written as the person reads it. Rows shorter than the widest are padded, so the
 * columns line up.
 */
export function sheetTablesOf(
	sheets: ReadonlyArray<{ readonly name: string; readonly rows: ReadonlyArray<ReadonlyArray<SheetCell>> }>,
	maxRows: number,
	format: CellFormat,
): ReadonlyArray<SheetTable> {
	return sheets.map(({ name, rows }) => ({ name, table: tableOf(rows, maxRows, format) }));
}

function tableOf(rows: ReadonlyArray<ReadonlyArray<SheetCell>>, maxRows: number, format: CellFormat): CsvTable {
	const width = Math.max(0, ...rows.map((row) => row.length));
	const texts = rows.map((row) => Array.from({ length: width }, (_, column) => cellText(row[column] ?? null, format)));
	const [header = [], ...body] = texts;
	const isTruncated = body.length > maxRows;

	return { header, rows: isTruncated ? body.slice(0, maxRows) : body, isTruncated };
}

function cellText(value: SheetCell, format: CellFormat): string {
	if (value === null) {
		return '';
	}

	if (value instanceof Date) {
		return format.date(value);
	}

	if (typeof value === 'number') {
		return format.number(value);
	}

	return typeof value === 'boolean' ? format.boolean(value) : value;
}
