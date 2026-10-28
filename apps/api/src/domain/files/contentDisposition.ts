// Characters a quoted header value cannot carry as they are.
const UNSAFE_IN_QUOTES = /["\\]/g;
const NON_PRINTABLE_ASCII = /[^\x20-\x7e]/g;
// encodeURIComponent leaves these as they are, but RFC 5987 wants them encoded.
const RESERVED_IN_EXT_VALUE = /['()*]/g;
const FALLBACK_NAME = 'download';

/**
 * `Content-Disposition: attachment` with the file's own name: an ASCII-only `filename` for old
 * clients, and the exact name, in UTF-8, as `filename*` (RFC 6266 and RFC 5987). Names never hold
 * control characters (the name rules refuse them), so the header cannot be split.
 */
export function attachmentDisposition(fileName: string): string {
	const asciiName = fileName.normalize('NFKD').replace(NON_PRINTABLE_ASCII, '').replace(UNSAFE_IN_QUOTES, '_');
	const fallbackName = asciiName.trim() === '' ? FALLBACK_NAME : asciiName;
	const encodedName = encodeURIComponent(fileName).replace(RESERVED_IN_EXT_VALUE, percentEncode);

	return `attachment; filename="${fallbackName}"; filename*=UTF-8''${encodedName}`;
}

function percentEncode(character: string): string {
	return `%${character.charCodeAt(0).toString(16).toUpperCase()}`;
}
