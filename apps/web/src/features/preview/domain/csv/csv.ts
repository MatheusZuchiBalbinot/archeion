import { CHARACTER } from '@/constants/archeion';

export type CsvTable = {
	readonly header: ReadonlyArray<string>;
	readonly rows: ReadonlyArray<ReadonlyArray<string>>;
	// More rows than shown: the preview is a look, not the whole sheet.
	readonly isTruncated: boolean;
};

type Delimiter = ',' | ';' | '\t';

const DELIMITERS: ReadonlyArray<Delimiter> = [',', ';', '\t'];
const QUOTE = '"';

type Field = {
	readonly value: string;
	// Where the field stops: at its delimiter, its line break or the end of the text.
	readonly end: number;
};

type CsvRecord = {
	readonly fields: ReadonlyArray<string>;
	// Where its last field stops: at a line break or the end of the text.
	readonly end: number;
};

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

// Records until `limit`. Fields are read a character at a time: the only way to honor quotes across lines.
function readRecords(text: string, delimiter: Delimiter, limit: number): ReadonlyArray<ReadonlyArray<string>> {
	const records: Array<ReadonlyArray<string>> = [];
	let index = 0;

	while (index < text.length && records.length < limit) {
		const record = readRecord(text, index, delimiter);
		const lineBreakLength = lineBreakLengthAt(text, record.end);
		// Only quotes left at the end of the text, with nothing in them: no row of their own.
		const isEmptyTail = lineBreakLength === 0 && record.fields.length === 1 && record.fields[0] === '';

		if (!isEmptyTail) {
			records.push(record.fields);
		}

		index = record.end + lineBreakLength;
	}

	return records;
}

function readRecord(text: string, start: number, delimiter: Delimiter): CsvRecord {
	const fields: string[] = [];
	let field = readField(text, start, delimiter);

	fields.push(field.value);

	while (text[field.end] === delimiter) {
		field = readField(text, field.end + 1, delimiter);
		fields.push(field.value);
	}

	return { fields, end: field.end };
}

// A field may open with a quoted part; whatever follows it, up to the delimiter, is kept as written.
function readField(text: string, start: number, delimiter: Delimiter): Field {
	const quoted = text[start] === QUOTE ? readQuoted(text, start + 1) : { value: '', end: start };
	let value = quoted.value;
	let index = quoted.end;

	while (index < text.length && !isFieldEnd(text[index], delimiter)) {
		value += text[index];
		index += 1;
	}

	return { value, end: index };
}

// The quoted part from just past its opening quote: a doubled quote is one quote, and an unclosed one runs to the end.
function readQuoted(text: string, start: number): Field {
	let value = '';
	let index = start;

	while (index < text.length) {
		const char = text[index];

		if (char !== QUOTE) {
			value += char;
			index += 1;
			continue;
		}

		if (text[index + 1] !== QUOTE) {
			return { value, end: index + 1 };
		}

		value += QUOTE;
		index += 2;
	}

	return { value, end: index };
}

function isFieldEnd(char: string | undefined, delimiter: Delimiter): boolean {
	return char === delimiter || char === CHARACTER.lineFeed || char === CHARACTER.carriageReturn;
}

// \r\n is one line break.
function lineBreakLengthAt(text: string, index: number): number {
	if (text[index] === CHARACTER.carriageReturn && text[index + 1] === CHARACTER.lineFeed) {
		return 2;
	}

	return text[index] === CHARACTER.carriageReturn || text[index] === CHARACTER.lineFeed ? 1 : 0;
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
