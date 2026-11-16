import { describe, expect, it } from 'vitest';

import { isTyping, NO_PREFIX, TYPE_AHEAD_RESET_MS, typeAheadTarget, typedPrefixAfter } from './typeAhead';

const NAMES = ['Casa', 'Trabalho', 'relatório anual.pdf', 'Relatório mensal.pdf', 'rascunho.txt'];

describe('typeAheadTarget', () => {
	it('finds the first name the typed text starts with, ignoring case and accents', () => {
		expect(typeAheadTarget(NAMES, 0, 'rel')).toBe(2);
		expect(typeAheadTarget(NAMES, 0, 'RELATORIO M')).toBe(3);
	});

	it('keeps the item under focus while the name typed still fits it', () => {
		expect(typeAheadTarget(NAMES, 3, 're')).toBe(3);
	});

	it('walks through the names that start with one letter pressed again and again, wrapping around', () => {
		expect(typeAheadTarget(NAMES, 2, 'r')).toBe(3);
		expect(typeAheadTarget(NAMES, 3, 'rr')).toBe(4);
		expect(typeAheadTarget(NAMES, 4, 'rrr')).toBe(2);
	});

	it('finds nothing when no name starts with it', () => {
		expect(typeAheadTarget(NAMES, 0, 'xyz')).toBeNull();
		expect(typeAheadTarget([], -1, 'a')).toBeNull();
	});
});

describe('typedPrefixAfter', () => {
	it('adds to what was typed, and starts again after a pause', () => {
		const first = typedPrefixAfter(NO_PREFIX, 'r', 10_000);
		const second = typedPrefixAfter(first, 'e', 10_000 + TYPE_AHEAD_RESET_MS);

		expect(second.text).toBe('re');
		expect(typedPrefixAfter(second, 'c', second.at + TYPE_AHEAD_RESET_MS + 1).text).toBe('c');
		expect(isTyping(second, second.at + TYPE_AHEAD_RESET_MS)).toBe(true);
		expect(isTyping(second, second.at + TYPE_AHEAD_RESET_MS + 1)).toBe(false);
		expect(isTyping(NO_PREFIX, 0)).toBe(false);
	});
});
