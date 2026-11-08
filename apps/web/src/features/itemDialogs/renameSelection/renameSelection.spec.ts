import { describe, expect, it } from 'vitest';

import { NODE_KIND } from '@archeion/shared';

import { renameSelectionEnd } from './renameSelection';

describe('renameSelectionEnd', () => {
	it('stops before the extension of a file', () => {
		expect(renameSelectionEnd({ kind: NODE_KIND.file, name: 'relatorio final.txt' })).toBe('relatorio final'.length);
	});

	it('keeps only the last extension out', () => {
		expect(renameSelectionEnd({ kind: NODE_KIND.file, name: 'a.b.c' })).toBe('a.b'.length);
	});

	it('selects all of a file without an extension', () => {
		expect(renameSelectionEnd({ kind: NODE_KIND.file, name: '.bashrc' })).toBe('.bashrc'.length);
	});

	it('selects all of a folder, dots included', () => {
		expect(renameSelectionEnd({ kind: NODE_KIND.folder, name: 'v1.2 notas' })).toBe('v1.2 notas'.length);
	});
});
