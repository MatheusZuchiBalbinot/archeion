import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { numericColumnsOf, parseCsv } from './csv';

describe('parseCsv', () => {
	it('reads a header and rows separated by commas', () => {
		expect(parseCsv('mes,valor\nout,120\nnov,98', 10)).toEqual({
			header: ['mes', 'valor'],
			rows: [
				['out', '120'],
				['nov', '98'],
			],
			isTruncated: false,
		});
	});

	it('takes the semicolon that spreadsheets write where the comma is the decimal mark', () => {
		expect(parseCsv('mes;valor\nout;120,50\r\n', 10).rows).toEqual([['out', '120,50']]);
	});

	it('keeps delimiters, line breaks and doubled quotes inside quoted fields', () => {
		expect(parseCsv('nome,obs\n"Silva, Ana","disse ""oi""\nduas vezes"', 10).rows).toEqual([
			['Silva, Ana', 'disse "oi"\nduas vezes'],
		]);
	});

	it('drops the byte order mark some exports start with', () => {
		expect(parseCsv('﻿mes,valor\nout,1', 10).header).toEqual(['mes', 'valor']);
	});

	it('stops after the rows asked for and says there were more', () => {
		const table = parseCsv('n\n1\n2\n3', 2);

		expect(table.rows).toEqual([['1'], ['2']]);
		expect(table.isTruncated).toBe(true);
	});

	it('reads back any table of plain fields written with commas', () => {
		const plainField = fc.stringMatching(/^[a-z0-9 ]{1,8}$/);
		const tables = fc.array(fc.array(plainField, { minLength: 2, maxLength: 4 }), { minLength: 2, maxLength: 6 });

		fc.assert(
			fc.property(tables, (records) => {
				const width = records[0]?.length ?? 0;
				const square = records.map((record) => Array.from({ length: width }, (_, index) => record[index] ?? 'x'));
				const text = square.map((record) => record.join(',')).join('\n');
				const table = parseCsv(text, square.length);

				expect([table.header, ...table.rows]).toEqual(square);
			}),
		);
	});
});

describe('numericColumnsOf', () => {
	it('marks the columns whose filled cells are all numbers, as Brazilian and English sheets write them', () => {
		const table = parseCsv(
			'Data;Descrição;Valor;Taxa;Vazia\n03/10/2026;Mercado;-412,37;12%;\n05/10/2026;Salário;R$ 8.500,00;;\n06/10/2026;Livro;1,234.50;3.5%;\n',
			10,
		);

		expect(numericColumnsOf(table)).toEqual([false, false, true, true, false]);
	});

	it('does not take a column with a single word among the numbers', () => {
		const table = parseCsv('n\n1\ndois\n3\n', 10);

		expect(numericColumnsOf(table)).toEqual([false]);
	});
});
