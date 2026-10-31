import exifr from 'exifr';
import { unzipSync, type UnzipFileInfo } from 'fflate';
import { extractText } from 'unpdf';

import type { ReadContent } from '../../application/contents/contentReader';
import type { ContentKind } from '../../domain/files/readableContent';
import { assertUnreachable } from '../../lib/assertUnreachable';

// Enough for a long contract or a book chapter; past it the rest is left out of the index.
export const MAX_TEXT_CHARACTERS = 400_000;
// An Office part larger than this, once unpacked, is not a document but a zip bomb.
const MAX_UNPACKED_PART_BYTES = 20_000_000;
const WORD_BODY = 'word/document.xml';
const SHARED_STRINGS = 'xl/sharedStrings.xml';
const SLIDE_PATH = /^ppt\/slides\/slide(\d+)\.xml$/;
const XML_ENTITIES: Readonly<Record<string, string>> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const NUMERIC_ENTITY = /&#(x?)([0-9a-f]+);/gi;
const NAMED_ENTITY = /&(amp|lt|gt|quot|apos);/g;
const EXIF_DATE_FIELDS = ['DateTimeOriginal', 'CreateDate'];

/**
 * The text of a file (or the date of a photo), from its bytes and what kind of content it is.
 * Throws on bytes it cannot parse; the reader turns that into "unreadable".
 */
export async function extractContent(kind: ContentKind, bytes: Uint8Array): Promise<ReadContent> {
	switch (kind) {
		case 'pdf':
			return withText(await pdfText(bytes));
		case 'text':
			return withText(new TextDecoder('utf-8').decode(bytes));
		case 'wordDocument':
			return withText(xmlText(unpackParts(bytes, (name) => name === WORD_BODY).get(WORD_BODY) ?? ''));
		case 'presentation':
			return withText(slidesText(bytes));
		case 'spreadsheet':
			return withText(xmlText(unpackParts(bytes, (name) => name === SHARED_STRINGS).get(SHARED_STRINGS) ?? ''));
		case 'photo':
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

async function photoDate(bytes: Uint8Array): Promise<Date | null> {
	const tags: unknown = await exifr.parse(bytes, EXIF_DATE_FIELDS);

	return firstDateOf(tags);
}

function firstDateOf(tags: unknown): Date | null {
	if (typeof tags !== 'object' || tags === null) {
		return null;
	}

	const dates = Object.values(tags).filter((value): value is Date => value instanceof Date && !Number.isNaN(value.getTime()));

	return dates[0] ?? null;
}

// Only the parts asked for are unpacked, and only when their unpacked size is sane.
function unpackParts(bytes: Uint8Array, isWanted: (name: string) => boolean): ReadonlyMap<string, string> {
	const isSafeWanted = (file: UnzipFileInfo): boolean => isWanted(file.name) && file.originalSize <= MAX_UNPACKED_PART_BYTES;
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
	return { status: 'ready', text: text.slice(0, MAX_TEXT_CHARACTERS), takenAt: null };
}
