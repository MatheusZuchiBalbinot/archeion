import { z } from 'zod';

import { literalsOf, type Literals } from './literals';
import { MIME_TYPE, utf8ContentType } from './mimeTypes';

// What a file's bytes must look like for its extension to be accepted. Binary formats are
// recognized by their magic bytes; text formats have none, so they must be valid UTF-8 instead. A
// download-only file may hold anything: it is never shown nor read, only downloaded.
export type ExpectedContent =
	| { readonly kind: 'binary'; readonly mime: string }
	| { readonly kind: 'text'; readonly contentType: string }
	| { readonly kind: 'any'; readonly contentType: string };

export type FileCategory = z.infer<typeof fileCategorySchema>;

// How the web shows a file in place.
export type PreviewKind = 'image' | 'video' | 'pdf' | 'docx' | 'spreadsheet' | 'text' | 'markdown' | 'csv';

// How the indexer reads a file: its text, or (for a photo) the date it was taken.
export type ContentKind = 'pdf' | 'text' | 'wordDocument' | 'presentation' | 'spreadsheet' | 'photo';

// The kinds of file people tell apart: by icon, in the space used, and as a search filter.
export const fileCategorySchema = z.enum(['image', 'video', 'document', 'spreadsheet', 'presentation', 'archive', 'other']);

export const FILE_CATEGORY = literalsOf(fileCategorySchema.options);

export const EXPECTED_CONTENT_KIND = { binary: 'binary', text: 'text', any: 'any' } as const satisfies Literals<ExpectedContent['kind']>;

// A file of a name the registry does not know, where such files are accepted: stored and served as
// bytes of no type, so no browser ever shows or runs it.
export const DOWNLOAD_ONLY_CONTENT = { kind: 'any', contentType: MIME_TYPE.octetStream } as const satisfies ExpectedContent;

export const PREVIEW_KIND = {
	image: 'image',
	video: 'video',
	pdf: 'pdf',
	docx: 'docx',
	spreadsheet: 'spreadsheet',
	text: 'text',
	markdown: 'markdown',
	csv: 'csv',
} as const satisfies Literals<PreviewKind>;

export const CONTENT_KIND = {
	pdf: 'pdf',
	text: 'text',
	wordDocument: 'wordDocument',
	presentation: 'presentation',
	spreadsheet: 'spreadsheet',
	photo: 'photo',
} as const satisfies Literals<ContentKind>;

// Everything the app knows about one kind of file.
export type FileType = {
	readonly content: ExpectedContent;
	readonly category: FileCategory;
	// Null when the web has no reader for it (slides, archives): it gets its details and a download.
	readonly preview: PreviewKind | null;
	// Null when there is nothing to read (an archive; a GIF, whose format carries no date taken).
	readonly reading: ContentKind | null;
};

// Every file the app accepts, by extension: adding a type is a line here and, if it is read, an
// extractor. Left out on purpose: HTML, SVG, JavaScript and executables, which can run code or pass
// for something else. A Map, so a name like `x.constructor` finds nothing.
const FILE_TYPES: ReadonlyMap<string, FileType> = new Map<string, FileType>([
	['pdf', { content: binary(MIME_TYPE.pdf), category: 'document', preview: 'pdf', reading: 'pdf' }],
	['png', { content: binary(MIME_TYPE.png), category: 'image', preview: 'image', reading: 'photo' }],
	['jpg', { content: binary(MIME_TYPE.jpeg), category: 'image', preview: 'image', reading: 'photo' }],
	['jpeg', { content: binary(MIME_TYPE.jpeg), category: 'image', preview: 'image', reading: 'photo' }],
	['gif', { content: binary(MIME_TYPE.gif), category: 'image', preview: 'image', reading: null }],
	['webp', { content: binary(MIME_TYPE.webp), category: 'image', preview: 'image', reading: 'photo' }],
	// Played by the browser from its signed link; nothing is read from them.
	['mp4', { content: binary(MIME_TYPE.mp4), category: 'video', preview: 'video', reading: null }],
	['webm', { content: binary(MIME_TYPE.webm), category: 'video', preview: 'video', reading: null }],
	// Played where the browser can (Safari always; Chrome when the codec inside is one it knows).
	['mov', { content: binary(MIME_TYPE.quickTime), category: 'video', preview: 'video', reading: null }],
	// Kept and downloaded only: there is no audio player yet.
	['mp3', { content: binary(MIME_TYPE.mp3), category: 'other', preview: null, reading: null }],
	['m4a', { content: binary(MIME_TYPE.m4a), category: 'other', preview: null, reading: null }],
	['docx', { content: binary(MIME_TYPE.docx), category: 'document', preview: 'docx', reading: 'wordDocument' }],
	['xlsx', { content: binary(MIME_TYPE.xlsx), category: 'spreadsheet', preview: 'spreadsheet', reading: 'spreadsheet' }],
	['pptx', { content: binary(MIME_TYPE.pptx), category: 'presentation', preview: null, reading: 'presentation' }],
	['odt', { content: binary(MIME_TYPE.odt), category: 'document', preview: null, reading: null }],
	['ods', { content: binary(MIME_TYPE.ods), category: 'spreadsheet', preview: null, reading: null }],
	['zip', { content: binary(MIME_TYPE.zip), category: 'archive', preview: null, reading: null }],
	['txt', { content: text(utf8ContentType(MIME_TYPE.plainText)), category: 'document', preview: 'text', reading: 'text' }],
	['md', { content: text(utf8ContentType(MIME_TYPE.markdown)), category: 'document', preview: 'markdown', reading: 'text' }],
	['csv', { content: text(utf8ContentType(MIME_TYPE.csv)), category: 'spreadsheet', preview: 'csv', reading: 'text' }],
	['json', { content: text(utf8ContentType(MIME_TYPE.json)), category: 'document', preview: 'text', reading: 'text' }],
]);

/**
 * The lowercase extension of a file name, or null when it has none (`notes`, `.bashrc`, `report.`).
 */
export function fileExtensionOf(name: string): string | null {
	const dotIndex = name.lastIndexOf('.');
	const hasExtension = dotIndex > 0 && dotIndex < name.length - 1;

	if (!hasExtension) {
		return null;
	}

	return name.slice(dotIndex + 1).toLowerCase();
}

/**
 * What the app knows of a file with this name, or null when its extension is not accepted.
 */
export function fileTypeOf(name: string): FileType | null {
	const extension = fileExtensionOf(name);

	if (extension === null) {
		return null;
	}

	return FILE_TYPES.get(extension) ?? null;
}

/**
 * What the content of a file with this name must be, or null when the extension is not allowed.
 */
export function allowedFileTypeOf(name: string): ExpectedContent | null {
	return fileTypeOf(name)?.content ?? null;
}

/**
 * Every accepted extension, lowercase, in the registry's order: for telling the person what to send.
 */
export function acceptedExtensions(): ReadonlyArray<string> {
	return [...FILE_TYPES.keys()];
}

/**
 * The Content-Type a file of this type is stored and served with.
 */
export function contentTypeOf(expected: ExpectedContent): string {
	return expected.kind === EXPECTED_CONTENT_KIND.binary ? expected.mime : expected.contentType;
}

/**
 * Every accepted type with the Content-Type it is stored with, for what the server knows of a file
 * only by that: a type stored under the same Content-Type as another (`jpeg` and `jpg`) comes once.
 */
export function storedFileTypes(): ReadonlyMap<string, FileType> {
	return new Map(Array.from(FILE_TYPES.values(), (type) => [contentTypeOf(type.content), type] as const));
}

function binary(mime: string): ExpectedContent {
	return { kind: 'binary', mime };
}

function text(contentType: string): ExpectedContent {
	return { kind: 'text', contentType };
}
