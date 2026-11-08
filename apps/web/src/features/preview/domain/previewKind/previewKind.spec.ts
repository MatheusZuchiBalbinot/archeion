import { describe, expect, it } from 'vitest';

import { nextImageIndexOf, previewKindOf } from './previewKind';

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

describe('nextImageIndexOf', () => {
	it('skips what is not an image, and says when no image comes after', () => {
		const names = ['a.png', 'b.pdf', 'c.txt', 'd.jpg', 'e.docx'];

		expect(nextImageIndexOf(names, 0)).toBe(3);
		expect(nextImageIndexOf(names, 3)).toBeNull();
	});
});
