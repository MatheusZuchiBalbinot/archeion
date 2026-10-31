// The markers the reader puts before each page and slide, so an answer can cite where it read.
const PART_MARKER = /^\[(?:page|slide) \d+\]$/gm;
const WHITESPACE = /\s+/g;

/**
 * The start of a file's read text as one line, cut at a word near `maxLength` with an ellipsis,
 * without the page and slide markers.
 */
export function excerptOf(text: string, maxLength: number): string {
	const flat = text.replace(PART_MARKER, ' ').replace(WHITESPACE, ' ').trim();

	if (flat.length <= maxLength) {
		return flat;
	}

	const cut = flat.slice(0, maxLength);
	const lastSpace = cut.lastIndexOf(' ');
	const atWord = lastSpace > 0 ? cut.slice(0, lastSpace) : cut;

	return `${atWord.trimEnd()}…`;
}
