import { useQuery } from '@tanstack/react-query';

import type { ApiResult } from '@/api/client';
import { QUERY_KEYS } from '@/api/queryKeys';
import { readFromStorage } from '@/api/storageApi';

import type { PreviewSource } from './previewSource';

export type FileContent<T> =
	| { readonly status: 'loading' }
	// Over the limit the preview reads: it offers the download instead of fetching it all.
	| { readonly status: 'tooLarge' }
	| { readonly status: 'failed' }
	| { readonly status: 'ready'; readonly content: T };

type ContentForm = 'url' | 'text' | 'blob';

// The most text the preview (and the editor) reads: past this a page would hold too much of it.
export const TEXT_PREVIEW_MAX_BYTES = 2_000_000;

// A version's content never changes, but it can be large: kept while the preview is open and a
// moment after, not for the whole session.
const CONTENT_GC_MS = 60_000;
// The signed link lasts five minutes; a loaded image stays on screen past that.
const URL_STALE_MS = 4 * 60 * 1000;

/**
 * Where an image loads from: the signed link itself (an <img> ignores its "attachment").
 */
export function useFileUrl(source: PreviewSource): FileContent<string> {
	return useFileContent(source, Infinity, 'url', source.signedUrl);
}

/**
 * A file's text, for the text, Markdown and CSV previews.
 */
export function useFileText(source: PreviewSource, maxBytes: number): FileContent<string> {
	return useFileContent(source, maxBytes, 'text', () => readText(source));
}

/**
 * A file's bytes, for the PDF preview, which hands them to the browser's own viewer.
 */
export function useFileBlob(source: PreviewSource, maxBytes: number): FileContent<Blob> {
	return useFileContent(source, maxBytes, 'blob', () => readBlob(source));
}

function useFileContent<T>(source: PreviewSource, maxBytes: number, form: ContentForm, read: () => Promise<ApiResult<T>>): FileContent<T> {
	const isTooLarge = source.sizeBytes > maxBytes;
	const query = useQuery({
		queryKey: QUERY_KEYS.fileContent(source.cacheKey, form),
		queryFn: read,
		enabled: !isTooLarge,
		staleTime: form === 'url' ? URL_STALE_MS : Infinity,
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

async function readBlob(source: PreviewSource): Promise<ApiResult<Blob>> {
	const url = await source.signedUrl();

	if (!url.ok) {
		return url;
	}

	return readFromStorage(url.data);
}

async function readText(source: PreviewSource): Promise<ApiResult<string>> {
	const blob = await readBlob(source);

	if (!blob.ok) {
		return blob;
	}

	return { ok: true, data: await blob.data.text() };
}
