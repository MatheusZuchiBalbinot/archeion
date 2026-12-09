import {
	allowedFileTypeOf,
	contentTypeOf,
	DOWNLOAD_ONLY_CONTENT,
	EXPECTED_CONTENT_KIND,
	type ExpectedContent,
} from '@archeion/shared';

import type { StoredFile } from '../nodes/node';

export type ContentSample = {
	readonly detectedMime: string | null;
	readonly head: Uint8Array;
};

export type ContentVerdict =
	{ readonly isAccepted: true; readonly contentType: string } | { readonly isAccepted: false };

// So a 100 MB .txt never passes whole through the API.
export const TEXT_SAMPLE_BYTES = 64 * 1024;

const NUL_BYTE = 0;
const REJECTED: ContentVerdict = { isAccepted: false };

/**
 * Binary formats match by magic bytes; a text format has no magic bytes, is valid UTF-8 and carries no NUL byte. A
 * download-only file promised nothing.
 */
export function checkContent(expected: ExpectedContent, sample: ContentSample): ContentVerdict {
	if (expected.kind === EXPECTED_CONTENT_KIND.any) {
		return { isAccepted: true, contentType: expected.contentType };
	}

	if (expected.kind === EXPECTED_CONTENT_KIND.binary) {
		return sample.detectedMime === expected.mime ? { isAccepted: true, contentType: expected.mime } : REJECTED;
	}

	const isPlainText = sample.detectedMime === null && isUtf8WithoutNul(sample.head);

	return isPlainText ? { isAccepted: true, contentType: expected.contentType } : REJECTED;
}

/**
 * A checked PDF cannot become `relatorio.exe`, while `foto.jpg` can become `foto.jpeg`. A download-only file keeps a
 * name the registry does not know: as `dados.pdf` it would pass for a checked PDF.
 */
export function keepsContentType(file: StoredFile, newName: string): boolean {
	const expected = allowedFileTypeOf(newName);

	if (file.contentType === DOWNLOAD_ONLY_CONTENT.contentType) {
		return expected === null;
	}

	return expected !== null && contentTypeOf(expected) === file.contentType;
}

function isUtf8WithoutNul(bytes: Uint8Array): boolean {
	if (bytes.includes(NUL_BYTE)) {
		return false;
	}

	try {
		// `stream`: the sample may end in the middle of a character; that alone is not an error.
		new TextDecoder('utf-8', { fatal: true }).decode(bytes, { stream: true });

		return true;
	} catch {
		// `fatal` makes the decoder throw on the first invalid sequence: not UTF-8.
		return false;
	}
}
