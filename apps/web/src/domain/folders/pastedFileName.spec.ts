import { describe, expect, it } from 'vitest';

import { pastedFileName } from './pastedFileName';

const PASTED_AT = new Date(2026, 9, 30, 9, 5, 3);

describe('pastedFileName', () => {
	it('names a clipboard image by when it was pasted, keeping its type', () => {
		expect(pastedFileName('image.png', 'Imagem colada', PASTED_AT)).toBe('Imagem colada 2026-10-30 09.05.03.png');
		expect(pastedFileName('Image.JPG', 'Pasted image', PASTED_AT)).toBe('Pasted image 2026-10-30 09.05.03.jpg');
	});

	it('keeps the name of a file copied from the computer', () => {
		expect(pastedFileName('relatório.pdf', 'Imagem colada', PASTED_AT)).toBe('relatório.pdf');
		expect(pastedFileName('image.png.pdf', 'Imagem colada', PASTED_AT)).toBe('image.png.pdf');
		expect(pastedFileName('my-image.png', 'Imagem colada', PASTED_AT)).toBe('my-image.png');
	});
});
