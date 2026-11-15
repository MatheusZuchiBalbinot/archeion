import { z } from 'zod';

// A name that went through the schema below; a raw string cannot be passed where one is expected.
export type NodeName = z.output<typeof nodeNameSchema>;

export const MAX_NODE_NAME_LENGTH = 255;

const LAST_C0_CONTROL = 0x1f;
const DELETE_CONTROL = 0x7f;
const LAST_C1_CONTROL = 0x9f;
const PATH_SEPARATORS: ReadonlySet<string> = new Set(['/', '\\']);
// Bidirectional controls reorder what follows them on screen, so "b\u202Egnp.txt" shows as "btxt.png".
const BIDI_CONTROL = /\p{Bidi_Control}/u;
const RESERVED_NAMES: ReadonlySet<string> = new Set(['.', '..']);

// The single rule set for names: the API validates with it and the web checks forms with it.
export const nodeNameSchema = z
	.string()
	.transform(normalizeNodeName)
	.pipe(
		z
			.string()
			.min(1)
			.max(MAX_NODE_NAME_LENGTH)
			.refine(hasOnlyAllowedCharacters, { message: 'Name has a control character or a path separator' })
			.refine(isNotReserved, { message: 'Name is reserved' })
			.brand<'NodeName'>(),
	);

/**
 * The stored form of a name: NFC, so that a composed and a decomposed "é" are the same
 * name, and without surrounding whitespace.
 */
export function normalizeNodeName(rawName: string): string {
	return rawName.normalize('NFC').trim();
}

function hasOnlyAllowedCharacters(name: string): boolean {
	for (const character of name) {
		const codePoint = character.codePointAt(0) ?? 0;
		const isControl = codePoint <= LAST_C0_CONTROL || (codePoint >= DELETE_CONTROL && codePoint <= LAST_C1_CONTROL);

		if (isControl || PATH_SEPARATORS.has(character) || BIDI_CONTROL.test(character)) {
			return false;
		}
	}

	return true;
}

function isNotReserved(name: string): boolean {
	return !RESERVED_NAMES.has(name);
}
