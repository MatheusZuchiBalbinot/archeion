import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { excerptOf } from './excerpt';

describe('excerptOf', () => {
	it('keeps a short text whole, on one line and without page markers', () => {
		expect(excerptOf('[page 1]\nContrato de aluguel\n\n[page 2]\nCláusula   primeira', 200)).toBe(
			'Contrato de aluguel Cláusula primeira',
		);
	});

	it('cuts a long text at a word, with an ellipsis', () => {
		expect(excerptOf('um dois três quatro cinco', 12)).toBe('um dois…');
	});

	it('leaves slide markers out too', () => {
		expect(excerptOf('[slide 1]\nPlano\n\n[slide 2]\nMetas', 100)).toBe('Plano Metas');
	});

	it('never goes past the limit plus the ellipsis', () => {
		fc.assert(
			fc.property(fc.string(), fc.integer({ min: 1, max: 300 }), (text, maxLength) => {
				expect(excerptOf(text, maxLength).length).toBeLessThanOrEqual(maxLength + 1);
			}),
		);
	});
});
