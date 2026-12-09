import { describe, expect, it } from 'vitest';

import { extractContent } from '../contents/extractContent';
import { pdfDocument, spreadsheet, wordDocument } from './sampleDocuments';

describe('sample documents', () => {
	it('makes a PDF the content reader reads page by page, accents included', async () => {
		const pdf = await pdfDocument('Contrato', [
			{ title: 'Cláusula 1', paragraphs: ['O locatário pagará a caução de três aluguéis.'] },
			{ title: 'Cláusula 2', paragraphs: ['- Multa por rescisão antecipada.'] },
		]);
		const content = await extractContent('pdf', pdf);

		expect(content.status === 'ready' ? content.text : '').toMatch(
			/\[page 1\][\s\S]*caução de três aluguéis[\s\S]*\[page 2\][\s\S]*rescisão/,
		);
	});

	it('makes Word and Excel files the content reader reads', async () => {
		const letter = await extractContent('wordDocument', wordDocument('Carta', ['Peço meu desligamento & agradeço.']));
		const sheet = await extractContent(
			'spreadsheet',
			spreadsheet([
				{
					name: 'Gastos',
					rows: [
						['Mês', 'Valor'],
						['Outubro', 120.5],
					],
				},
			]),
		);

		expect(letter.status === 'ready' ? letter.text : '').toContain('Peço meu desligamento & agradeço.');
		expect(sheet.status === 'ready' ? sheet.text : '').toContain('Outubro');
	});
});
