import { z } from 'zod';

// What a file's bytes must look like for its extension to be accepted. Binary formats are
// recognized by their magic bytes; text formats have none, so they must be valid UTF-8 instead.
export type ExpectedContent = { readonly kind: 'binary'; readonly mime: string } | { readonly kind: 'text'; readonly contentType: string };

export type FileCategory = z.infer<typeof fileCategorySchema>;

// The kinds of file people tell apart: by icon, in the space used, and as a search filter.
export const fileCategorySchema = z.enum(['image', 'document', 'spreadsheet', 'presentation', 'archive', 'other']);

// How the web shows a file in place.
export type PreviewKind = 'image' | 'pdf' | 'docx' | 'spreadsheet' | 'text' | 'markdown' | 'csv';

// How the indexer reads a file: its text, or (for a photo) the date it was taken.
export type ContentKind = 'pdf' | 'text' | 'wordDocument' | 'presentation' | 'spreadsheet' | 'photo';

// Everything the app knows about one kind of file.
export type FileType = {
	readonly content: ExpectedContent;
	readonly category: FileCategory;
	// Null when the web has no reader for it (slides, archives): it gets its details and a download.
	readonly preview: PreviewKind | null;
	// Null when there is nothing to read (an archive; a GIF, whose format carries no date taken).
	readonly reading: ContentKind | null;
};

const OFFICE_MIME_PREFIX = 'application/vnd.openxmlformats-officedocument';

// Every file the app accepts, by extension: adding a type is a line here and, if it is read, an
// extractor. Left out on purpose: HTML, SVG, JavaScript and executables, which can run code or pass
// for something else. A Map, so a name like `x.constructor` finds nothing.
const FILE_TYPES: ReadonlyMap<string, FileType> = new Map<string, FileType>([
	['pdf', { content: binary('application/pdf'), category: 'document', preview: 'pdf', reading: 'pdf' }],
	['png', { content: binary('image/png'), category: 'image', preview: 'image', reading: 'photo' }],
	['jpg', { content: binary('image/jpeg'), category: 'image', preview: 'image', reading: 'photo' }],
	['jpeg', { content: binary('image/jpeg'), category: 'image', preview: 'image', reading: 'photo' }],
	['gif', { content: binary('image/gif'), category: 'image', preview: 'image', reading: null }],
	['webp', { content: binary('image/webp'), category: 'image', preview: 'image', reading: 'photo' }],
	['docx', { content: binary(`${OFFICE_MIME_PREFIX}.wordprocessingml.document`), category: 'document', preview: 'docx', reading: 'wordDocument' }],
	['xlsx', { content: binary(`${OFFICE_MIME_PREFIX}.spreadsheetml.sheet`), category: 'spreadsheet', preview: 'spreadsheet', reading: 'spreadsheet' }],
	[
		'pptx',
		{ content: binary(`${OFFICE_MIME_PREFIX}.presentationml.presentation`), category: 'presentation', preview: null, reading: 'presentation' },
	],
	['zip', { content: binary('application/zip'), category: 'archive', preview: null, reading: null }],
	['txt', { content: text('text/plain; charset=utf-8'), category: 'document', preview: 'text', reading: 'text' }],
	['md', { content: text('text/markdown; charset=utf-8'), category: 'document', preview: 'markdown', reading: 'text' }],
	['csv', { content: text('text/csv; charset=utf-8'), category: 'spreadsheet', preview: 'csv', reading: 'text' }],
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
 * The Content-Type a file of this type is stored and served with.
 */
export function contentTypeOf(expected: ExpectedContent): string {
	return expected.kind === 'binary' ? expected.mime : expected.contentType;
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
