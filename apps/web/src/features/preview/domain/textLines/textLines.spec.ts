import { describe, expect, it } from 'vitest';

import { textLinesOf } from './textLines';

describe('textLinesOf', () => {
	it('splits on any line break and drops the empty line after the last break', () => {
		expect(textLinesOf('um\r\ndois\rtrês\n\nquatro\n', 10)).toEqual({
			lines: ['um', 'dois', 'três', '', 'quatro'],
			isTruncated: false,
		});
	});

	it('keeps a text without breaks as one line, and an empty text as one empty line', () => {
		expect(textLinesOf('só uma', 10).lines).toEqual(['só uma']);
		expect(textLinesOf('', 10).lines).toEqual(['']);
	});

	it('stops at the limit and says there is more', () => {
		expect(textLinesOf('a\nb\nc\n', 2)).toEqual({ lines: ['a', 'b'], isTruncated: true });
	});
});
