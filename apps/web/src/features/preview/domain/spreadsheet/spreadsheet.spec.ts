import { describe, expect, it } from 'vitest';

import { numericColumnsOf } from '../csv/csv';
import { sheetTablesOf, type CellFormat } from './spreadsheet';

const PT_BR: CellFormat = {
	number: (value) => new Intl.NumberFormat('pt-BR').format(value),
	date: (value) => new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC' }).format(value),
	boolean: (value) => (value ? 'VERDADEIRO' : 'FALSO'),
};

describe('sheetTablesOf', () => {
	it('takes the first row as the header and writes numbers, dates and booleans as the person reads them', () => {
		const rows = [
			['Mês', 'Valor', 'Pago em', 'Pago'],
			['Out', 8500.5, new Date(Date.UTC(2026, 9, 5)), true],
			['Nov', -412.37, null, false],
		];
		const [sheet] = sheetTablesOf([{ name: 'Gastos', rows }], 10, PT_BR);

		expect(sheet?.name).toBe('Gastos');
		expect(sheet?.table.rows).toEqual([
			['Out', '8.500,5', '05/10/2026', 'VERDADEIRO'],
			['Nov', '-412,37', '', 'FALSO'],
		]);
		expect(sheet === undefined ? [] : numericColumnsOf(sheet.table)).toEqual([false, true, false, false]);
	});

	it('pads short rows so the columns line up, and stops at the row limit', () => {
		const rows = [['a', 'b', 'c'], ['1'], ['2'], ['3']];
		const [sheet] = sheetTablesOf([{ name: 'S', rows }], 2, PT_BR);

		expect(sheet?.table.rows).toEqual([
			['1', '', ''],
			['2', '', ''],
		]);
		expect(sheet?.table.isTruncated).toBe(true);
	});

	it('reads an empty sheet as an empty table', () => {
		expect(sheetTablesOf([{ name: 'Vazia', rows: [] }], 10, PT_BR)[0]?.table).toEqual({
			header: [],
			rows: [],
			isTruncated: false,
		});
	});
});
