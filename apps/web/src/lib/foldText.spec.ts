import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { foldText } from './foldText';

describe('foldText', () => {
	it('drops accents and case', () => {
		expect(foldText('Finanças')).toBe('financas');
		expect(foldText('CAUÇÃO')).toBe('caucao');
	});

	it('is idempotent', () => {
		fc.assert(fc.property(fc.string(), (text) => foldText(foldText(text)) === foldText(text)));
	});
});
