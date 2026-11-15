import exifr from 'exifr';
import { unzipSync, type UnzipFileInfo } from 'fflate';
import { extractText } from 'unpdf';

import { CONTENT_KIND, type ContentKind } from '@archeion/shared';

import type { ReadContent } from '../../application/contents/contentReader';
import { assertUnreachable } from '../../lib/assertUnreachable';

// Enough for a long contract or a book chapter; past it the rest is left out of the index.
const MAX_TEXT_CHARACTERS = 400_000;
// An Office part larger than this, once unpacked, is not a document but a zip bomb; and so is a
// file whose wanted parts add up past the total, or come in more pieces than any deck has slides.
// The unpacker sets aside each part's declared size before reading it, so these are checked first.
const MAX_UNPACKED_PART_BYTES = 20_000_000;
const MAX_UNPACKED_TOTAL_BYTES = 60_000_000;
const MAX_UNPACKED_PARTS = 1000;
// Control characters have no place in a document's text, and two of them mark the search's
// highlights: a file holding them could fake one. Matching them is the point of the expression.
// oxlint-disable-next-line no-control-regex
const CONTROL_CHARACTERS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const WORD_BODY = 'word/document.xml';
const SHARED_STRINGS = 'xl/sharedStrings.xml';
const SLIDE_PATH = /^ppt\/slides\/slide(\d+)\.xml$/;
const XML_ENTITIES: Readonly<Record<string, string>> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const NUMERIC_ENTITY = /&#(x?)([0-9a-f]+);/gi;
const NAMED_ENTITY = /&(amp|lt|gt|quot|apos);/g;
const EXIF_DATE_FIELDS = ['DateTimeOriginal', 'CreateDate'];
// "2025:07:16 22:30:00", as EXIF writes it: the camera's clock, with no zone.
const EXIF_DATE = /^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})$/;

/**
 * The text of a file (or the date of a photo), from its bytes and what kind of content it is.
 * Throws on bytes it cannot parse; the reader turns that into "unreadable".
 */
export async function extractContent(kind: ContentKind, bytes: Uint8Array): Promise<ReadContent> {
	switch (kind) {
		case CONTENT_KIND.pdf:
			return withText(await pdfText(bytes));
		case CONTENT_KIND.text:
			return withText(new TextDecoder('utf-8').decode(bytes));
		case CONTENT_KIND.wordDocument:
			return withText(xmlText(unpackParts(bytes, (name) => name === WORD_BODY).get(WORD_BODY) ?? ''));
		case CONTENT_KIND.presentation:
			return withText(slidesText(bytes));
		case CONTENT_KIND.spreadsheet:
			return withText(xmlText(unpackParts(bytes, (name) => name === SHARED_STRINGS).get(SHARED_STRINGS) ?? ''));
		case CONTENT_KIND.photo:
			return { status: 'ready', text: '', takenAt: await photoDate(bytes) };
		default:
			return assertUnreachable(kind);
	}
}

// Each page under a "[page N]" line, so an answer can say where it read something.
async function pdfText(bytes: Uint8Array): Promise<string> {
	const { text: pages } = await extractText(bytes, { mergePages: false });

	return pages.map((page, index) => `[page ${String(index + 1)}]\n${page.trim()}`).join('\n\n');
}

function slidesText(bytes: Uint8Array): string {
	const slides = [...unpackParts(bytes, (name) => SLIDE_PATH.test(name))].map(([name, xml]) => ({
		number: Number(SLIDE_PATH.exec(name)?.[1] ?? 0),
		xml,
	}));
	const inOrder = slides.toSorted((left, right) => left.number - right.number);

	return inOrder.map((slide) => `[slide ${String(slide.number)}]\n${xmlText(slide.xml)}`).join('\n\n');
}

/**
 * The camera's clock as if it were UTC: the photo's own time of day, the same whatever the zone of
 * the process that reads it. Clients show it in UTC, so 1 a.m. stays 1 a.m. of that day. The text
 * is read here because exifr would build the date in the process's zone.
 */
async function photoDate(bytes: Uint8Array): Promise<Date | null> {
	const tags: unknown = await exifr.parse(bytes, { pick: EXIF_DATE_FIELDS, reviveValues: false });

	if (typeof tags !== 'object' || tags === null) {
		return null;
	}

	const dates = Object.values(tags).map(wallClockOf);

	return dates.find((date) => date !== null) ?? null;
}

function wallClockOf(value: unknown): Date | null {
	const parts = typeof value === 'string' ? EXIF_DATE.exec(value.trim()) : null;

	if (parts === null) {
		return null;
	}

	const [year, month, day, hour, minute, second] = parts.slice(1).map(Number);
	const date = new Date(Date.UTC(year ?? 0, (month ?? 0) - 1, day, hour, minute, second));
	// A field the camera left as zeros, or a day past the month's end, is no date.
	const isRealDate = date.getUTCMonth() === (month ?? 0) - 1 && date.getUTCDate() === day;

	return isRealDate ? date : null;
}

// Only the parts asked for are unpacked, and only when they are sane one by one and together; past
// that the file is no document, and the reader takes it as unreadable.
function unpackParts(bytes: Uint8Array, isWanted: (name: string) => boolean): ReadonlyMap<string, string> {
	let totalBytes = 0;
	let partCount = 0;

	function isSafeWanted(file: UnzipFileInfo): boolean {
		if (!isWanted(file.name)) {
			return false;
		}

		totalBytes += file.originalSize;
		partCount += 1;

		const isTooBig = file.originalSize > MAX_UNPACKED_PART_BYTES || totalBytes > MAX_UNPACKED_TOTAL_BYTES || partCount > MAX_UNPACKED_PARTS;

		if (isTooBig) {
			throw new Error('The archive unpacks past what a document holds');
		}

		return true;
	}

	const parts = unzipSync(bytes, { filter: isSafeWanted });
	const decoder = new TextDecoder('utf-8');

	return new Map(Object.entries(parts).map(([name, data]) => [name, decoder.decode(data)]));
}

// Office XML as plain text: a paragraph or a row per line, the tags dropped, the entities read.
function xmlText(xml: string): string {
	const withBreaks = xml.replace(/<\/(w:p|a:p|si|row)>/g, '\n').replace(/<w:tab\/>/g, '\t');
	const withoutTags = withBreaks.replace(/<[^>]+>/g, '');

	return decodeEntities(withoutTags)
		.replace(/\n{3,}/g, '\n\n')
		.trim();
}

function decodeEntities(text: string): string {
	return text.replace(NUMERIC_ENTITY, decodeNumericEntity).replace(NAMED_ENTITY, (_match, name: string) => XML_ENTITIES[name] ?? '');
}

function decodeNumericEntity(_match: string, hexMarker: string, digits: string): string {
	const codePoint = Number.parseInt(digits, hexMarker === '' ? 10 : 16);

	return Number.isFinite(codePoint) && codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : '';
}

function withText(text: string): ReadContent {
	return { status: 'ready', text: text.replace(CONTROL_CHARACTERS, '').slice(0, MAX_TEXT_CHARACTERS), takenAt: null };
}
