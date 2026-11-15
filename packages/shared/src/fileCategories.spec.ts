import { describe, expect, it } from 'vitest';

import { fileCategoryOf, fileCategoryOfContentType, mediaTypesOf } from './fileCategories';

describe('fileCategoryOf', () => {
	it.each([
		['foto.JPG', 'image'],
		['contrato.pdf', 'document'],
		['notas.md', 'document'],
		['contas.csv', 'spreadsheet'],
		['aula.pptx', 'presentation'],
		['backup.zip', 'archive'],
		['viagem.mp4', 'video'],
	])('reads %s as %s', (name, category) => {
		expect(fileCategoryOf(name)).toBe(category);
	});

	it.each(['sem-extensao', '.bashrc', 'x.constructor', 'livro.epub'])('falls back to other for %s', (name) => {
		expect(fileCategoryOf(name)).toBe('other');
	});
});

describe('fileCategoryOfContentType', () => {
	it.each([
		['image/webp', 'image'],
		['text/csv; charset=utf-8', 'spreadsheet'],
		['Application/PDF', 'document'],
		['application/zip', 'archive'],
		['application/octet-stream', 'other'],
	])('reads %s as %s', (contentType, category) => {
		expect(fileCategoryOfContentType(contentType)).toBe(category);
	});
});

describe('mediaTypesOf', () => {
	it('lists the media types of a category, which read back as it', () => {
		expect(mediaTypesOf('spreadsheet')).toEqual([
			'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
			'application/vnd.oasis.opendocument.spreadsheet',
			'text/csv',
		]);

		for (const mediaType of mediaTypesOf('document')) {
			expect(fileCategoryOfContentType(mediaType)).toBe('document');
		}
	});
});
