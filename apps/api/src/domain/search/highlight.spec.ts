import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { HIGHLIGHT_START, HIGHLIGHT_STOP, splitHighlights } from './highlight';

describe('splitHighlights', () => {
	it('splits the marked words from the text around them', () => {
		const marked = `… o ${HIGHLIGHT_START}aviso${HIGHLIGHT_STOP} de ${HIGHLIGHT_START}demissão${HIGHLIGHT_STOP} foi entregue`;

		expect(splitHighlights(marked)).toEqual([
			{ text: '… o ', isMatch: false },
			{ text: 'aviso', isMatch: true },
			{ text: ' de ', isMatch: false },
			{ text: 'demissão', isMatch: true },
			{ text: ' foi entregue', isMatch: false },
		]);
	});

	it('keeps every character of the text, and never yields an empty part', () => {
		const text = fc.string().map((value) => value.replaceAll(HIGHLIGHT_START, '').replaceAll(HIGHLIGHT_STOP, ''));
		const segments = fc.array(fc.tuple(text, fc.boolean()));

		fc.assert(
			fc.property(segments, (pieces) => {
				const marked = pieces
					.map(([piece, isMatch]) => (isMatch ? `${HIGHLIGHT_START}${piece}${HIGHLIGHT_STOP}` : piece))
					.join('');
				const parts = splitHighlights(marked);

				expect(parts.map((part) => part.text).join('')).toBe(pieces.map(([piece]) => piece).join(''));
				expect(parts.every((part) => part.text !== '')).toBe(true);
			}),
		);
	});
});
