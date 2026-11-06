import { DIFF_LINE } from '@/constants/archeion';

export type DiffLine =
	| { readonly kind: 'same'; readonly text: string; readonly oldNumber: number; readonly newNumber: number }
	| { readonly kind: 'removed'; readonly text: string; readonly oldNumber: number }
	| { readonly kind: 'added'; readonly text: string; readonly newNumber: number };

export type TextDiff = { readonly status: 'ready'; readonly lines: ReadonlyArray<DiffLine> } | { readonly status: 'tooDifferent' };

// A run of unchanged lines folded away, between the changes and the few lines kept around them.
export type DiffRow = DiffLine | { readonly kind: 'skipped'; readonly count: number };

type Edit = { readonly kind: 'same' | 'removed' | 'added'; readonly text: string };

// The edits the search may go through before it gives up: the memory it keeps grows with their
// square, and two texts that far apart are better compared side by side than line by line.
const MAX_DIFF_EDITS = 2000;

type WalkBackInput = {
	readonly trace: ReadonlyArray<Int32Array>;
	readonly oldLines: ReadonlyArray<string>;
	readonly newLines: ReadonlyArray<string>;
	readonly offset: number;
};

// One step of the search: the furthest x on each diagonal so far, and the step's number of edits.
type StepInput = {
	readonly furthest: Int32Array;
	readonly offset: number;
	readonly diagonal: number;
	readonly edits: number;
};

/**
 * The lines of `before` and `after` as a shortest list of kept, removed and added lines (Myers'
 * algorithm), numbered as in each text. The lines both texts start and end with are set aside
 * first, so a small change to a long text stays cheap.
 */
export function diffLines(before: string, after: string): TextDiff {
	const oldLines = splitLines(before);
	const newLines = splitLines(after);
	const prefix = commonPrefixLength(oldLines, newLines);
	const suffix = commonSuffixLength(oldLines.slice(prefix), newLines.slice(prefix));
	const middle = shortestEdits(oldLines.slice(prefix, oldLines.length - suffix), newLines.slice(prefix, newLines.length - suffix));

	if (middle === null) {
		return { status: 'tooDifferent' };
	}

	const same = (text: string): Edit => ({ kind: 'same', text });
	const edits = [...oldLines.slice(0, prefix).map(same), ...middle, ...oldLines.slice(oldLines.length - suffix).map(same)];

	return { status: 'ready', lines: numbered(edits) };
}

/**
 * The diff as rows to show: every change with `context` unchanged lines around it, and each longer
 * unchanged run in between folded into one "skipped" row.
 */
export function foldUnchanged(lines: ReadonlyArray<DiffLine>, context: number): ReadonlyArray<DiffRow> {
	const isNearChange = lines.map((_line, index) =>
		lines.slice(Math.max(0, index - context), index + context + 1).some((near) => near.kind !== DIFF_LINE.same),
	);
	const rows: DiffRow[] = [];
	let skipped = 0;

	for (const [index, line] of lines.entries()) {
		if (isNearChange[index] !== true) {
			skipped += 1;
			continue;
		}

		if (skipped > 0) {
			rows.push({ kind: 'skipped', count: skipped });
			skipped = 0;
		}

		rows.push(line);
	}

	return skipped > 0 ? [...rows, { kind: 'skipped', count: skipped }] : rows;
}

function splitLines(text: string): ReadonlyArray<string> {
	return text.replace(/\r\n?/g, '\n').split('\n');
}

function commonPrefixLength(left: ReadonlyArray<string>, right: ReadonlyArray<string>): number {
	let length = 0;

	while (length < left.length && length < right.length && left[length] === right[length]) {
		length += 1;
	}

	return length;
}

function commonSuffixLength(left: ReadonlyArray<string>, right: ReadonlyArray<string>): number {
	let length = 0;

	while (length < left.length && length < right.length && left[left.length - 1 - length] === right[right.length - 1 - length]) {
		length += 1;
	}

	return length;
}

/**
 * Myers' O((N+M)·D) search: for each number of edits d, the furthest point reached on every
 * diagonal k; the trace of those rows walks back to the edits. Null past MAX_DIFF_EDITS.
 */
function shortestEdits(oldLines: ReadonlyArray<string>, newLines: ReadonlyArray<string>): ReadonlyArray<Edit> | null {
	const oldLength = oldLines.length;
	const newLength = newLines.length;
	const maxEdits = Math.min(oldLength + newLength, MAX_DIFF_EDITS);
	const offset = maxEdits + 1;
	const furthest = new Int32Array(2 * offset + 1);
	const trace: Int32Array[] = [];

	for (let edits = 0; edits <= maxEdits; edits += 1) {
		trace.push(furthest.slice());

		for (let diagonal = -edits; diagonal <= edits; diagonal += 2) {
			const goesDown = isDownStep({ furthest, offset, diagonal, edits });
			let x = goesDown ? reachedOn(furthest, offset + diagonal + 1) : reachedOn(furthest, offset + diagonal - 1) + 1;
			let y = x - diagonal;

			while (x < oldLength && y < newLength && oldLines[x] === newLines[y]) {
				x += 1;
				y += 1;
			}

			furthest[offset + diagonal] = x;

			if (x >= oldLength && y >= newLength) {
				return walkBack({ trace, oldLines, newLines, offset });
			}
		}
	}

	return null;
}

function walkBack({ trace, oldLines, newLines, offset }: WalkBackInput): ReadonlyArray<Edit> {
	const edits: Edit[] = [];
	let x = oldLines.length;
	let y = newLines.length;

	for (let step = trace.length - 1; step >= 0; step -= 1) {
		const furthest = trace[step] ?? new Int32Array();
		const diagonal = x - y;
		const cameDown = isDownStep({ furthest, offset, diagonal, edits: step });
		const previousDiagonal = cameDown ? diagonal + 1 : diagonal - 1;
		const previousX = reachedOn(furthest, offset + previousDiagonal);
		const previousY = previousX - previousDiagonal;

		while (x > previousX && y > previousY) {
			edits.push({ kind: 'same', text: oldLines[x - 1] ?? '' });
			x -= 1;
			y -= 1;
		}

		if (step === 0) {
			break;
		}

		if (x === previousX) {
			edits.push({ kind: 'added', text: newLines[y - 1] ?? '' });
			y -= 1;
			continue;
		}

		edits.push({ kind: 'removed', text: oldLines[x - 1] ?? '' });
		x -= 1;
	}

	return edits.toReversed();
}

// Whether diagonal k is reached from k + 1 (a line added) rather than from k - 1 (a line removed):
// at the lower edge it must be, at the upper edge it cannot be, and between them the further one wins.
function isDownStep({ furthest, offset, diagonal, edits }: StepInput): boolean {
	if (diagonal === -edits) {
		return true;
	}

	return diagonal !== edits && reachedOn(furthest, offset + diagonal - 1) < reachedOn(furthest, offset + diagonal + 1);
}

function reachedOn(furthest: Int32Array, index: number): number {
	return furthest[index] ?? 0;
}

function numbered(edits: ReadonlyArray<Edit>): ReadonlyArray<DiffLine> {
	let oldNumber = 0;
	let newNumber = 0;

	return edits.map((edit): DiffLine => {
		if (edit.kind === DIFF_LINE.added) {
			newNumber += 1;

			return { kind: 'added', text: edit.text, newNumber };
		}

		oldNumber += 1;

		if (edit.kind === DIFF_LINE.removed) {
			return { kind: 'removed', text: edit.text, oldNumber };
		}

		newNumber += 1;

		return { kind: 'same', text: edit.text, oldNumber, newNumber };
	});
}
