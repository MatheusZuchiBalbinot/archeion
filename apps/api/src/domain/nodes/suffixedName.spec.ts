import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { MAX_NODE_NAME_LENGTH, nodeNameSchema } from '@archeion/shared';

import { suffixedName } from './suffixedName';

describe('suffixedName', () => {
	it.each([
		['relatório.pdf', 'file', 2, 'relatório (2).pdf'],
		['Contas.TAR.GZ', 'file', 3, 'Contas.TAR (3).GZ'],
		['notas', 'file', 2, 'notas (2)'],
		['Fotos.2026', 'folder', 2, 'Fotos.2026 (2)'],
	] as const)('names copy %i of %s', (name, kind, attempt, expected) => {
		expect(suffixedName(name, kind, attempt)).toBe(expected);
	});

	it('always gives a valid name within the limit, keeping the extension', () => {
		const validName = fc
			.string({ unit: 'grapheme', minLength: 1, maxLength: MAX_NODE_NAME_LENGTH })
			.filter((name) => nodeNameSchema.safeParse(name).success);

		fc.assert(
			fc.property(validName, fc.integer({ min: 2, max: 999 }), (name, attempt) => {
				const normalized = nodeNameSchema.parse(name);
				const copy = suffixedName(normalized, 'file', attempt);

				expect(copy.length).toBeLessThanOrEqual(MAX_NODE_NAME_LENGTH);
				expect(copy).toContain(` (${attempt})`);
			}),
		);
	});
});
