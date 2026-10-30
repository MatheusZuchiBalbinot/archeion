import { useQuery } from '@tanstack/react-query';

import type { FileDto } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { getDownloadLink } from '@/api/filesApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { readFromStorage } from '@/api/storageApi';

export type FileContent<T> =
	| { readonly status: 'loading' }
	// Over the limit the preview reads: it offers the download instead of fetching it all.
	| { readonly status: 'tooLarge' }
	| { readonly status: 'failed' }
	| { readonly status: 'ready'; readonly content: T };

// A version's content never changes (a new upload is a new `updatedAt`), but it can be large:
// kept while the preview is open and a moment after, not for the whole session.
const CONTENT_GC_MS = 60_000;

/**
 * A file's text, for the text, Markdown and CSV previews.
 */
export function useFileText(file: FileDto, maxBytes: number): FileContent<string> {
	return useFileContent(file, maxBytes, 'text', readText);
}

/**
 * A file's bytes, for the PDF preview, which hands them to the browser's own viewer.
 */
export function useFileBlob(file: FileDto, maxBytes: number): FileContent<Blob> {
	return useFileContent(file, maxBytes, 'blob', readBlob);
}

function useFileContent<T>(file: FileDto, maxBytes: number, form: 'text' | 'blob', read: (fileId: string) => Promise<ApiResult<T>>): FileContent<T> {
	const isTooLarge = file.sizeBytes > maxBytes;
	const query = useQuery({
		queryKey: QUERY_KEYS.fileContent(file.id, file.updatedAt, form),
		queryFn: () => read(file.id),
		enabled: !isTooLarge,
		staleTime: Infinity,
		gcTime: CONTENT_GC_MS,
		refetchOnWindowFocus: false,
	});

	if (isTooLarge) {
		return { status: 'tooLarge' };
	}

	if (query.data === undefined) {
		return { status: 'loading' };
	}

	return query.data.ok ? { status: 'ready', content: query.data.data } : { status: 'failed' };
}

// A fresh signed link each time: one fetched for an earlier preview may have expired.
async function readBlob(fileId: string): Promise<ApiResult<Blob>> {
	const link = await getDownloadLink(fileId);

	if (!link.ok) {
		return link;
	}

	return readFromStorage(link.data.url);
}

async function readText(fileId: string): Promise<ApiResult<string>> {
	const blob = await readBlob(fileId);

	if (!blob.ok) {
		return blob;
	}

	return { ok: true, data: await blob.data.text() };
}
