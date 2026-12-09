import { storedFileTypes, type ContentKind } from '@archeion/shared';

const KIND_BY_CONTENT_TYPE: ReadonlyMap<string, ContentKind> = new Map(
	Array.from(storedFileTypes()).flatMap(([contentType, type]) =>
		type.reading === null ? [] : [[contentType, type.reading] as const],
	),
);

// A zip or a GIF has nothing the indexer can use.
export const READABLE_CONTENT_TYPES: ReadonlyArray<string> = [...KIND_BY_CONTENT_TYPE.keys()];

export function contentKindOf(contentType: string): ContentKind | null {
	return KIND_BY_CONTENT_TYPE.get(contentType) ?? null;
}
