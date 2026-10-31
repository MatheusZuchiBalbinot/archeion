import { allowedFileTypeOf, contentTypeOf } from '@archeion/shared';

// How a file's content is read: its text, or (for a photo) the date it was taken.
export type ContentKind = 'pdf' | 'text' | 'wordDocument' | 'presentation' | 'spreadsheet' | 'photo';

const KIND_BY_EXTENSION: ReadonlyArray<readonly [string, ContentKind]> = [
	['pdf', 'pdf'],
	['txt', 'text'],
	['md', 'text'],
	['csv', 'text'],
	['docx', 'wordDocument'],
	['pptx', 'presentation'],
	['xlsx', 'spreadsheet'],
	['jpg', 'photo'],
	['png', 'photo'],
	['webp', 'photo'],
];

// The stored content type of each kind, from the same table that accepts uploads.
const KIND_BY_CONTENT_TYPE: ReadonlyMap<string, ContentKind> = new Map(KIND_BY_EXTENSION.flatMap(toContentTypeEntry));

// What the indexer reads; a zip or a GIF has nothing it can use.
export const READABLE_CONTENT_TYPES: ReadonlyArray<string> = [...KIND_BY_CONTENT_TYPE.keys()];

export function contentKindOf(contentType: string): ContentKind | null {
	return KIND_BY_CONTENT_TYPE.get(contentType) ?? null;
}

function toContentTypeEntry([extension, kind]: readonly [string, ContentKind]): ReadonlyArray<readonly [string, ContentKind]> {
	const expected = allowedFileTypeOf(`file.${extension}`);

	return expected === null ? [] : [[contentTypeOf(expected), kind]];
}
