export type TextLines = {
	readonly lines: ReadonlyArray<string>;
	// More lines than shown: the preview is a look, the download has the rest.
	readonly isTruncated: boolean;
};

/**
 * A text's lines, up to `maxLines`, whatever line breaks it uses. The break that ends the last
 * line does not make an empty line after it.
 */
export function textLinesOf(text: string, maxLines: number): TextLines {
	const lines = text.split(/\r\n|\r|\n/);
	const hasClosingBreak = lines.length > 1 && lines.at(-1) === '';
	const all = hasClosingBreak ? lines.slice(0, -1) : lines;
	const isTruncated = all.length > maxLines;

	return { lines: isTruncated ? all.slice(0, maxLines) : all, isTruncated };
}
