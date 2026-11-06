import { allowedFileTypeOf, contentTypeOf, EXPECTED_CONTENT_KIND, type ExpectedContent } from '@archeion/shared';

import type { StoredFile } from '../nodes/node';

// What the API learns from the uploaded bytes: the type the magic bytes point to, if any, and
// the first bytes of the file.
export type ContentSample = {
	readonly detectedMime: string | null;
	readonly head: Uint8Array;
};

export type ContentVerdict = { readonly isAccepted: true; readonly contentType: string } | { readonly isAccepted: false };

// Text formats are checked on this much of the file only, so a 100 MB .txt never passes whole
// through the API.
export const TEXT_SAMPLE_BYTES = 64 * 1024;

const NUL_BYTE = 0;
const REJECTED: ContentVerdict = { isAccepted: false };

/**
 * Whether the bytes are what the extension promised. Binary formats must match by magic bytes; a
 * text format must have no magic bytes at all, be valid UTF-8 and carry no NUL byte.
 */
export function checkContent(expected: ExpectedContent, sample: ContentSample): ContentVerdict {
	if (expected.kind === EXPECTED_CONTENT_KIND.binary) {
		return sample.detectedMime === expected.mime ? { isAccepted: true, contentType: expected.mime } : REJECTED;
	}

	const isPlainText = sample.detectedMime === null && isUtf8WithoutNul(sample.head);

	return isPlainText ? { isAccepted: true, contentType: expected.contentType } : REJECTED;
}

/**
 * A file may be renamed only to an allowed extension of the same content type: a checked PDF
 * cannot become `relatorio.exe`, while `foto.jpg` can become `foto.jpeg`.
 */
export function keepsContentType(file: StoredFile, newName: string): boolean {
	const expected = allowedFileTypeOf(newName);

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
