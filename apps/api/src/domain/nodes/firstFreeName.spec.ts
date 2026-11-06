import { describe, expect, it } from 'vitest';

import { NameConflictError } from '../errors';
import { firstFreeName } from './firstFreeName';

describe('firstFreeName', () => {
	it('takes the first copy the folder does not have, the suffix before the extension', async () => {
		const taken = new Set(['contrato (2).pdf', 'contrato (3).pdf']);
		const isTaken = (candidate: string): Promise<boolean> => Promise.resolve(taken.has(candidate));

		expect(await firstFreeName({ name: 'contrato.pdf', kind: 'file', isTaken })).toBe('contrato (4).pdf');
	});

	it('refuses as a name conflict when every copy it tries is taken', async () => {
		const isTaken = (): Promise<boolean> => Promise.resolve(true);

		await expect(firstFreeName({ name: 'Fotos', kind: 'folder', isTaken })).rejects.toBeInstanceOf(NameConflictError);
	});
});
