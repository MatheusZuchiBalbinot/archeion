import { storedFileTypes, type ContentKind } from '@archeion/shared';

// How each stored Content-Type is read, from the one table of file types.
const KIND_BY_CONTENT_TYPE: ReadonlyMap<string, ContentKind> = new Map(
	Array.from(storedFileTypes()).flatMap(([contentType, type]) => (type.reading === null ? [] : [[contentType, type.reading] as const])),
);

// What the indexer reads; a zip or a GIF has nothing it can use.
export const READABLE_CONTENT_TYPES: ReadonlyArray<string> = [...KIND_BY_CONTENT_TYPE.keys()];

export function contentKindOf(contentType: string): ContentKind | null {
	return KIND_BY_CONTENT_TYPE.get(contentType) ?? null;
}
