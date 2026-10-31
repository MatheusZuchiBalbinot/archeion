import { describe, expect, it } from 'vitest';

import { previewKindOf } from './previewKind';

describe('previewKindOf', () => {
	it.each([
		['praia.PNG', 'image'],
		['contrato.pdf', 'pdf'],
		['notas.txt', 'text'],
		['LEIA-ME.md', 'markdown'],
		['gastos.csv', 'csv'],
		['planilha.xlsx', 'spreadsheet'],
		['carta.docx', 'docx'],
		['fotos.zip', 'none'],
		['sem-extensao', 'none'],
	])('shows %s as %s', (name, kind) => {
		expect(previewKindOf(name)).toBe(kind);
	});
});
