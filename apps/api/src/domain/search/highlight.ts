export type HighlightPart = {
	readonly text: string;
	readonly isMatch: boolean;
};

// Control characters the content reader strips from every text it keeps, so a document cannot fake
// a highlight by containing them.
export const HIGHLIGHT_START = '\u0002';
export const HIGHLIGHT_STOP = '\u0003';

/**
 * A snippet marked by the database as plain parts: what matched and what is around it. A client
 * draws them as elements; no markup ever leaves the API.
 */
export function splitHighlights(marked: string): ReadonlyArray<HighlightPart> {
	const parts = marked
		.split(HIGHLIGHT_START)
		.flatMap(partsOfChunk)
		.filter((part) => part.text !== '');

	return parts.reduce<ReadonlyArray<HighlightPart>>(joinPlainText, []);
}

// What follows a start marker: the match up to its stop, then plain text. The first chunk, and a
// start with no stop, are plain text.
function partsOfChunk(chunk: string, index: number): ReadonlyArray<HighlightPart> {
	const stopAt = chunk.indexOf(HIGHLIGHT_STOP);

	if (index === 0 || stopAt === -1) {
		return [{ text: chunk.replaceAll(HIGHLIGHT_STOP, ''), isMatch: false }];
	}

	const rest = chunk.slice(stopAt + HIGHLIGHT_STOP.length).replaceAll(HIGHLIGHT_STOP, '');

	return [
		{ text: chunk.slice(0, stopAt), isMatch: true },
		{ text: rest, isMatch: false },
	];
}

function joinPlainText(joined: ReadonlyArray<HighlightPart>, part: HighlightPart): ReadonlyArray<HighlightPart> {
	const last = joined.at(-1);
	const isPlainAfterPlain = last !== undefined && !last.isMatch && !part.isMatch;

	if (isPlainAfterPlain) {
		return [...joined.slice(0, -1), { text: last.text + part.text, isMatch: false }];
	}

	return [...joined, part];
}
