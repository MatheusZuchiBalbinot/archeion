// Markdown read into plain data for the preview to draw as React elements: never HTML, so a file
// cannot inject markup or script into the page whatever it holds.

export type Inline =
	| { readonly type: 'text'; readonly text: string }
	| { readonly type: 'code'; readonly text: string }
	| { readonly type: 'strong'; readonly text: string }
	| { readonly type: 'em'; readonly text: string }
	| { readonly type: 'link'; readonly text: string; readonly href: string };

export type Block =
	| { readonly type: 'heading'; readonly level: 1 | 2 | 3 | 4 | 5 | 6; readonly content: ReadonlyArray<Inline> }
	| { readonly type: 'paragraph'; readonly content: ReadonlyArray<Inline> }
	| { readonly type: 'list'; readonly isOrdered: boolean; readonly items: ReadonlyArray<ReadonlyArray<Inline>> }
	| { readonly type: 'quote'; readonly content: ReadonlyArray<Inline> }
	| { readonly type: 'code'; readonly text: string }
	| { readonly type: 'rule' };

const HEADING = /^(#{1,6})\s+(.*)$/;
const UNORDERED_ITEM = /^\s*[-*+]\s+(.*)$/;
const ORDERED_ITEM = /^\s*\d+[.)]\s+(.*)$/;
const QUOTE_LINE = /^>\s?(.*)$/;
const RULE = /^\s*([-*_])(\s*\1){2,}\s*$/;
const FENCE = /^\s*```/;
// Each alternative is bounded by a character it cannot contain, so matching stays linear.
const INLINE = /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(\*[^*\n]+\*|_[^_\n]+_)|(\[[^\]\n]+\]\([^)\s]+\))/g;
const SAFE_URL = /^(https?:|mailto:)/i;

type Read = { readonly block: Block | null; readonly next: number };

type Taken = { readonly lines: ReadonlyArray<string>; readonly next: number };

/**
 * The common part of Markdown: headings, paragraphs, lists, quotes, fenced code and rules, with
 * code, bold, italic and links inside text. Anything else reads as plain text. A link to anything
 * but http, https or mailto stays text, so a `javascript:` link cannot run.
 */
export function parseMarkdown(text: string): ReadonlyArray<Block> {
	const lines = text.replace(/\r\n?/g, '\n').split('\n');
	const blocks: Block[] = [];
	let index = 0;

	while (index < lines.length) {
		const read = readBlock(lines, index);

		if (read.block !== null) {
			blocks.push(read.block);
		}

		index = read.next;
	}

	return blocks;
}

export function parseInline(text: string): ReadonlyArray<Inline> {
	const parts: Inline[] = [];
	let last = 0;

	for (const match of text.matchAll(INLINE)) {
		const start = match.index;

		if (start > last) {
			parts.push({ type: 'text', text: text.slice(last, start) });
		}

		parts.push(inlineOf(match[0]));
		last = start + match[0].length;
	}

	if (last < text.length) {
		parts.push({ type: 'text', text: text.slice(last) });
	}

	return parts;
}

function readBlock(lines: ReadonlyArray<string>, start: number): Read {
	const line = lines[start] ?? '';

	if (line.trim() === '') {
		return { block: null, next: start + 1 };
	}

	if (FENCE.test(line)) {
		return readFence(lines, start);
	}

	const heading = HEADING.exec(line);

	if (heading !== null) {
		const level = (heading[1] ?? '#').length as 1 | 2 | 3 | 4 | 5 | 6;

		return { block: { type: 'heading', level, content: parseInline(heading[2] ?? '') }, next: start + 1 };
	}

	if (RULE.test(line)) {
		return { block: { type: 'rule' }, next: start + 1 };
	}

	if (UNORDERED_ITEM.test(line) || ORDERED_ITEM.test(line)) {
		return readList(lines, start);
	}

	if (QUOTE_LINE.test(line)) {
		return readQuote(lines, start);
	}

	return readParagraph(lines, start);
}

// Lines that continue a paragraph: not blank and not the start of another kind of block.
function isParagraphLine(line: string): boolean {
	const startsAnotherBlock =
		FENCE.test(line) || HEADING.test(line) || RULE.test(line) || UNORDERED_ITEM.test(line) || ORDERED_ITEM.test(line) || QUOTE_LINE.test(line);

	return line.trim() !== '' && !startsAnotherBlock;
}

// The consecutive lines from `start` that `belongs` accepts.
function takeLines(lines: ReadonlyArray<string>, start: number, belongs: (line: string) => boolean): Taken {
	const taken: string[] = [];
	let index = start;

	while (index < lines.length && belongs(lines[index] ?? '')) {
		taken.push(lines[index] ?? '');
		index += 1;
	}

	return { lines: taken, next: index };
}

// A paragraph's lines are joined by spaces, as Markdown joins them.
function readParagraph(lines: ReadonlyArray<string>, start: number): Read {
	const taken = takeLines(lines, start, isParagraphLine);
	const joined = taken.lines.map((line) => line.trim()).join(' ');

	return { block: { type: 'paragraph', content: parseInline(joined) }, next: taken.next };
}

function readQuote(lines: ReadonlyArray<string>, start: number): Read {
	const taken = takeLines(lines, start, (line) => QUOTE_LINE.test(line));
	const joined = taken.lines.map(quoteTextOf).join(' ');

	return { block: { type: 'quote', content: parseInline(joined) }, next: taken.next };
}

function quoteTextOf(line: string): string {
	return (QUOTE_LINE.exec(line)?.[1] ?? '').trim();
}

function readList(lines: ReadonlyArray<string>, start: number): Read {
	const isOrdered = ORDERED_ITEM.test(lines[start] ?? '');
	const pattern = isOrdered ? ORDERED_ITEM : UNORDERED_ITEM;
	const items: Array<ReadonlyArray<Inline>> = [];
	let index = start;

	while (index < lines.length) {
		const match = pattern.exec(lines[index] ?? '');

		if (match === null) {
			break;
		}

		items.push(parseInline(match[1] ?? ''));
		index += 1;
	}

	return { block: { type: 'list', isOrdered, items }, next: index };
}

// Code between fences, kept exactly; an unclosed fence runs to the end of the file.
function readFence(lines: ReadonlyArray<string>, start: number): Read {
	const body: string[] = [];
	let index = start + 1;

	while (index < lines.length && !FENCE.test(lines[index] ?? '')) {
		body.push(lines[index] ?? '');
		index += 1;
	}

	return { block: { type: 'code', text: body.join('\n') }, next: index + 1 };
}

function inlineOf(token: string): Inline {
	if (token.startsWith('`')) {
		return { type: 'code', text: token.slice(1, -1) };
	}

	if (token.startsWith('**')) {
		return { type: 'strong', text: token.slice(2, -2) };
	}

	if (token.startsWith('[')) {
		return linkOf(token);
	}

	return { type: 'em', text: token.slice(1, -1) };
}

function linkOf(token: string): Inline {
	const closing = token.indexOf('](');
	const text = token.slice(1, closing);
	const href = token.slice(closing + 2, -1);

	return SAFE_URL.test(href) ? { type: 'link', text, href } : { type: 'text', text };
}
