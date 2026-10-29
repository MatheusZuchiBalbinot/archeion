import { describe, expect, it } from 'vitest';

import { fileCategoryOf, fileCategoryOfContentType } from './fileCategory';

describe('fileCategoryOf', () => {
	it.each([
		['foto.JPG', 'image'],
		['contrato.pdf', 'document'],
		['notas.md', 'document'],
		['contas.csv', 'spreadsheet'],
		['aula.pptx', 'presentation'],
		['backup.zip', 'archive'],
	])('reads %s as %s', (name, category) => {
		expect(fileCategoryOf(name)).toBe(category);
	});

	it.each(['sem-extensao', '.bashrc', 'x.constructor', 'video.mp4'])('falls back to other for %s', (name) => {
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
