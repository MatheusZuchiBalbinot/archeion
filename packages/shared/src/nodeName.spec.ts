import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { MAX_NODE_NAME_LENGTH, nodeNameSchema, normalizeNodeName } from './nodeName';

const FORBIDDEN_CHARACTERS = ['/', '\\', '\u0000', '\u001f', '\u007f', '\u009f'];
// Each bidirectional control: one of them makes "b\u202Egnp.txt" read as "btxt.png".
const BIDI_CONTROLS = [
	'\u061c',
	'\u200e',
	'\u200f',
	'\u202a',
	'\u202b',
	'\u202c',
	'\u202d',
	'\u202e',
	'\u2066',
	'\u2067',
	'\u2068',
	'\u2069',
];

describe('normalizeNodeName', () => {
	it('is idempotent', () => {
		fc.assert(
			fc.property(fc.string({ unit: 'grapheme' }), (rawName) => {
				const once = normalizeNodeName(rawName);

				expect(normalizeNodeName(once)).toBe(once);
			}),
		);
	});

	it('turns a composed and a decomposed accent into the same name', () => {
		expect(normalizeNodeName('Relatório')).toBe(normalizeNodeName('Relatório'));
	});
});

describe('nodeNameSchema', () => {
	it('never accepts a name with a control character or a path separator', () => {
		const forbiddenCharacter = fc.constantFrom(...FORBIDDEN_CHARACTERS, ...BIDI_CONTROLS);

		fc.assert(
			fc.property(fc.string(), forbiddenCharacter, fc.string(), (before, forbidden, after) => {
				expect(nodeNameSchema.safeParse(`${before}${forbidden}${after}`).success).toBe(false);
			}),
		);
	});

	it('accepts what it returns: the parsed name parses again to itself', () => {
		fc.assert(
			fc.property(fc.string({ unit: 'grapheme', maxLength: 40 }), (rawName) => {
				const parsed = nodeNameSchema.safeParse(rawName);

				fc.pre(parsed.success);

				expect(nodeNameSchema.parse(parsed.data)).toBe(parsed.data);
			}),
		);
	});

	it.each(['', '   ', '.', '..'])('rejects %j', (rawName) => {
		expect(nodeNameSchema.safeParse(rawName).success).toBe(false);
	});

	it('rejects a name over the length limit and accepts one at it', () => {
		expect(nodeNameSchema.safeParse('a'.repeat(MAX_NODE_NAME_LENGTH + 1)).success).toBe(false);
		expect(nodeNameSchema.safeParse('a'.repeat(MAX_NODE_NAME_LENGTH)).success).toBe(true);
	});

	it('trims the name it returns', () => {
		expect(nodeNameSchema.parse('  Contratos 2026  ')).toBe('Contratos 2026');
	});
});
