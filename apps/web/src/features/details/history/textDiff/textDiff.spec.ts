import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { diffLines, foldUnchanged, type DiffLine } from './textDiff';

function linesOf(diff: ReturnType<typeof diffLines>): ReadonlyArray<DiffLine> {
	if (diff.status !== 'ready') {
		throw new Error('The texts were too different');
	}

	return diff.lines;
}

describe('diffLines', () => {
	it('keeps what did not change and numbers the lines as in each text', () => {
		const lines = linesOf(diffLines('título\nlinha velha\nfim', 'título\nlinha nova\nlinha extra\nfim'));

		expect(lines).toEqual([
			{ kind: 'same', text: 'título', oldNumber: 1, newNumber: 1 },
			{ kind: 'removed', text: 'linha velha', oldNumber: 2 },
			{ kind: 'added', text: 'linha nova', newNumber: 2 },
			{ kind: 'added', text: 'linha extra', newNumber: 3 },
			{ kind: 'same', text: 'fim', oldNumber: 3, newNumber: 4 },
		]);
	});

	it('rebuilds both texts from its lines, with as few changes as a line-by-line comparison allows', () => {
		const text = fc.array(fc.constantFrom('a', 'b', 'c', 'd', ''), { maxLength: 30 }).map((lines) => lines.join('\n'));

		fc.assert(
			fc.property(text, text, (before, after) => {
				const lines = linesOf(diffLines(before, after));
				const kept = lines.filter((line) => line.kind !== 'added').map((line) => line.text);
				const made = lines.filter((line) => line.kind !== 'removed').map((line) => line.text);

				expect(kept.join('\n')).toBe(before);
				expect(made.join('\n')).toBe(after);
				expect(lines.filter((line) => line.kind === 'same')).toHaveLength(
					longestCommonSubsequence(before.split('\n'), after.split('\n')),
				);
			}),
		);
	});

	it('finds no change between equal texts', () => {
		expect(linesOf(diffLines('a\nb', 'a\nb')).every((line) => line.kind === 'same')).toBe(true);
	});
});

describe('foldUnchanged', () => {
	it('keeps the changes with a little context and folds the long runs between them', () => {
		const before = Array.from({ length: 20 }, (_line, index) => `linha ${String(index + 1)}`);
		const after = before.with(9, 'linha dez mudou');
		const rows = foldUnchanged(linesOf(diffLines(before.join('\n'), after.join('\n'))), 2);

		expect(rows.map((row) => (row.kind === 'skipped' ? `…${String(row.count)}` : row.kind))).toEqual([
			'…7',
			'same',
			'same',
			'removed',
			'added',
			'same',
			'same',
			'…8',
		]);
	});
});

function longestCommonSubsequence(left: ReadonlyArray<string>, right: ReadonlyArray<string>): number {
	const lengths = Array.from({ length: left.length + 1 }, () => Array.from({ length: right.length + 1 }, () => 0));

	for (let row = 1; row <= left.length; row += 1) {
		for (let column = 1; column <= right.length; column += 1) {
			const isSame = left[row - 1] === right[column - 1];
			const diagonal = lengths[row - 1]?.[column - 1] ?? 0;
			const best = Math.max(lengths[row - 1]?.[column] ?? 0, lengths[row]?.[column - 1] ?? 0);

			(lengths[row] ?? [])[column] = isSame ? diagonal + 1 : best;
		}
	}

	return lengths[left.length]?.[right.length] ?? 0;
}
