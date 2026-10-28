import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { allowedFileTypeOf, contentTypeOf, fileExtensionOf } from './fileTypes';

describe('fileExtensionOf', () => {
	it.each([
		['relatório.PDF', 'pdf'],
		['arquivo.tar.gz', 'gz'],
		['notas', null],
		['.bashrc', null],
		['relatório.', null],
	])('reads %j as %j', (name, extension) => {
		expect(fileExtensionOf(name)).toBe(extension);
	});
});

describe('allowedFileTypeOf', () => {
	it('ignores the case of the extension', () => {
		fc.assert(
			fc.property(fc.constantFrom('pdf', 'png', 'jpg', 'docx', 'txt', 'csv'), fc.boolean(), (extension, isUpper) => {
				const name = `arquivo.${isUpper ? extension.toUpperCase() : extension}`;

				expect(allowedFileTypeOf(name)).toEqual(allowedFileTypeOf(`arquivo.${extension}`));
			}),
		);
	});

	it.each(['pagina.html', 'imagem.svg', 'script.js', 'programa.exe', 'objeto.constructor', 'proto.__proto__', 'sem-extensao'])(
		'refuses %s',
		(name) => {
			expect(allowedFileTypeOf(name)).toBeNull();
		},
	);

	it('stores jpg and jpeg with the same content type, and text with its charset', () => {
		const jpg = allowedFileTypeOf('a.jpg');
		const jpeg = allowedFileTypeOf('a.jpeg');
		const markdown = allowedFileTypeOf('a.md');

		expect(jpg).not.toBeNull();
		expect(jpg).toEqual(jpeg);
		expect(markdown === null ? null : contentTypeOf(markdown)).toBe('text/markdown; charset=utf-8');
	});
});
