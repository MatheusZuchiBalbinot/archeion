export type CsvTable = {
	readonly header: ReadonlyArray<string>;
	readonly rows: ReadonlyArray<ReadonlyArray<string>>;
	// More rows than shown: the preview is a look, not the whole sheet.
	readonly isTruncated: boolean;
};

type Delimiter = ',' | ';' | '\t';

const DELIMITERS: ReadonlyArray<Delimiter> = [',', ';', '\t'];
const QUOTE = '"';

/**
 * Reads CSV text into a header and rows, up to `maxRows` rows. Quoted fields may hold the
 * delimiter, line breaks and doubled quotes. The delimiter is the one the first line uses most:
 * a comma, a semicolon (what spreadsheets write where the comma is the decimal mark) or a tab.
 */
export function parseCsv(text: string, maxRows: number): CsvTable {
	const delimiter = detectDelimiter(text);
	// The header, the rows asked for, and one more: that one only tells whether there is more.
	const records = readRecords(withoutBom(text), delimiter, maxRows + 2);
	const [header = [], ...rows] = records;
	const isTruncated = rows.length > maxRows;

	return { header, rows: isTruncated ? rows.slice(0, maxRows) : rows, isTruncated };
}

function withoutBom(text: string): string {
	return text.startsWith('﻿') ? text.slice(1) : text;
}

// The delimiter the first line (outside quotes) uses most; a comma when it uses none.
function detectDelimiter(text: string): Delimiter {
	const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
	const unquoted = firstLine.replace(/"[^"]*"/g, '');
	const counts = DELIMITERS.map((delimiter) => ({ delimiter, count: unquoted.split(delimiter).length - 1 }));
	const noDelimiter: { delimiter: Delimiter; count: number } = { delimiter: ',', count: 0 };

	return counts.reduce((best, candidate) => (candidate.count > best.count ? candidate : best), noDelimiter).delimiter;
}

// Records until `limit`, one character at a time: the only way to honor quotes across lines.
// oxlint-disable-next-line complexity -- A parser of RFC 4180: one branch per kind of character is the clearest it gets.
function readRecords(text: string, delimiter: Delimiter, limit: number): ReadonlyArray<ReadonlyArray<string>> {
	const records: string[][] = [];
	let record: string[] = [];
	let field = '';
	let isQuoted = false;
	let index = 0;

	while (index < text.length && records.length < limit) {
		const char = text[index];
		const next = text[index + 1];

		if (isQuoted && char === QUOTE && next === QUOTE) {
			field += QUOTE;
			index += 2;
			continue;
		}

		if (isQuoted && char === QUOTE) {
			isQuoted = false;
			index += 1;
			continue;
		}

		if (isQuoted) {
			field += char;
			index += 1;
			continue;
		}

		if (char === QUOTE && field === '') {
			isQuoted = true;
			index += 1;
			continue;
		}

		if (char === delimiter) {
			record.push(field);
			field = '';
			index += 1;
			continue;
		}

		if (char === '\n' || char === '\r') {
			record.push(field);
			records.push(record);
			record = [];
			field = '';
			// \r\n is one line break.
			index += char === '\r' && next === '\n' ? 2 : 1;
			continue;
		}

		field += char;
		index += 1;
	}

	const hasPendingRecord = field !== '' || record.length > 0;

	if (hasPendingRecord && records.length < limit) {
		record.push(field);
		records.push(record);
	}

	return records;
}

// A number as people write it in a sheet: an optional sign and currency, digits grouped by dots,
// commas or spaces, a decimal part, and an optional percent sign ("-412,37", "R$ 8.500,00", "12%").
const NUMBER_CELL = /^[-+]?(?:R\$\s?|\$\s?|€\s?)?(?:\d{1,3}(?:[.,\s]\d{3})+|\d+)(?:[.,]\d+)?%?$/;

/**
 * For each column, whether every filled cell holds a number: such a column lines up on the right,
 * as a spreadsheet shows it. An empty column is not a number column.
 */
export function numericColumnsOf(table: CsvTable): ReadonlyArray<boolean> {
	return table.header.map((_, column) => isNumericColumn(table.rows, column));
}

function isNumericColumn(rows: ReadonlyArray<ReadonlyArray<string>>, column: number): boolean {
	const filled = rows.map((row) => (row[column] ?? '').trim()).filter((cell) => cell !== '');

	return filled.length > 0 && filled.every((cell) => NUMBER_CELL.test(cell));
}
