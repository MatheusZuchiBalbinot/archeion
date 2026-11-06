import { queryOptions, useQuery } from '@tanstack/react-query';

import type { ApiResult } from '@/api/client';
import { SIGNED_LINK_STALE_MS } from '@/api/drive/filesApi';
import { readFromStorage } from '@/api/drive/storageApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { CONTENT_FORM } from '@/constants/archeion';

import type { PreviewSource } from './previewSource';

export type FileContent<T> =
	| { readonly status: 'loading' }
	// Over the limit the preview reads: it offers the download instead of fetching it all.
	| { readonly status: 'tooLarge' }
	| { readonly status: 'failed' }
	| { readonly status: 'ready'; readonly content: T };

type ContentForm = 'url' | 'text' | 'bytes';

// The most text the preview (and the editor) reads: past this a page would hold too much of it.
export const TEXT_PREVIEW_MAX_BYTES = 2_000_000;

// A version's content never changes, but it can be large: kept while the preview is open and a
// moment after, not for the whole session.
const CONTENT_GC_MS = 60_000;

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
 * A file's bytes, for the previews that read them in the page (PDF, Word).
 */
export function useFileBytes(source: PreviewSource, maxBytes: number): FileContent<Uint8Array> {
	return useFileContent(source, maxBytes, 'bytes', () => readBytes(source));
}

function useFileContent<T>(source: PreviewSource, maxBytes: number, form: ContentForm, read: () => Promise<ApiResult<T>>): FileContent<T> {
	const isTooLarge = source.sizeBytes > maxBytes;
	const query = useQuery({ ...contentQuery(source, form, read), enabled: !isTooLarge });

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

async function readBytes(source: PreviewSource): Promise<ApiResult<Uint8Array>> {
	const blob = await readBlob(source);

	if (!blob.ok) {
		return blob;
	}

	return { ok: true, data: new Uint8Array(await blob.data.arrayBuffer()) };
}

async function readText(source: PreviewSource): Promise<ApiResult<string>> {
	const blob = await readBlob(source);

	if (!blob.ok) {
		return blob;
	}

	return { ok: true, data: await blob.data.text() };
}

function contentQuery<T>(source: PreviewSource, form: ContentForm, read: () => Promise<ApiResult<T>>) {
	return queryOptions({
		queryKey: QUERY_KEYS.fileContent(source.cacheKey, form),
		queryFn: read,
		staleTime: form === CONTENT_FORM.url ? SIGNED_LINK_STALE_MS : Infinity,
		gcTime: CONTENT_GC_MS,
		refetchOnWindowFocus: false,
	});
}
