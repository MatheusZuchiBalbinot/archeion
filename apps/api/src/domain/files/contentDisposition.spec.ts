import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { attachmentDisposition } from './contentDisposition';

describe('attachmentDisposition', () => {
	it('keeps the exact name in UTF-8 and an ASCII fallback', () => {
		expect(attachmentDisposition('relatório 2026.pdf')).toBe(
			`attachment; filename="relatorio 2026.pdf"; filename*=UTF-8''relat%C3%B3rio%202026.pdf`,
		);
	});

	it('escapes quotes and backslashes in the fallback', () => {
		expect(attachmentDisposition('a "b" c\\d.txt')).toBe(
			`attachment; filename="a _b_ c_d.txt"; filename*=UTF-8''a%20%22b%22%20c%5Cd.txt`,
		);
	});

	it('falls back to a neutral name when nothing ASCII is left', () => {
		expect(attachmentDisposition('文件')).toMatch(/^attachment; filename="download"; filename\*=UTF-8''%E6/);
	});

	it('never puts a line break or a stray quote in the header', () => {
		fc.assert(
			fc.property(fc.string({ unit: 'grapheme' }), (name) => {
				const header = attachmentDisposition(name);
				const fallback = /filename="(.*)"; filename\*/.exec(header)?.[1] ?? '';

				expect(header).not.toMatch(/[\r\n]/);
				expect(fallback).not.toMatch(/["\\]/);
			}),
		);
	});

	it('decodes back to the original name', () => {
		fc.assert(
			fc.property(fc.string({ unit: 'grapheme', minLength: 1 }), (name) => {
				const encoded = attachmentDisposition(name).split("UTF-8''")[1] ?? '';

				expect(decodeURIComponent(encoded)).toBe(name);
			}),
		);
	});
});
