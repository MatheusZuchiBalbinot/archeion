// What a file's bytes must look like for its extension to be accepted. Binary formats are
// recognized by their magic bytes; text formats have none, so they must be valid UTF-8 instead.
export type ExpectedContent = { readonly kind: 'binary'; readonly mime: string } | { readonly kind: 'text'; readonly contentType: string };

const OFFICE_MIME_PREFIX = 'application/vnd.openxmlformats-officedocument';

// PLAN.md, seção 2. Left out on purpose: HTML, SVG, JavaScript and executables, which can run
// code or pass for something else. A Map, so a name like `x.constructor` finds nothing.
const ALLOWED_FILE_TYPES: ReadonlyMap<string, ExpectedContent> = new Map<string, ExpectedContent>([
	['pdf', binary('application/pdf')],
	['png', binary('image/png')],
	['jpg', binary('image/jpeg')],
	['jpeg', binary('image/jpeg')],
	['gif', binary('image/gif')],
	['webp', binary('image/webp')],
	['docx', binary(`${OFFICE_MIME_PREFIX}.wordprocessingml.document`)],
	['xlsx', binary(`${OFFICE_MIME_PREFIX}.spreadsheetml.sheet`)],
	['pptx', binary(`${OFFICE_MIME_PREFIX}.presentationml.presentation`)],
	['zip', binary('application/zip')],
	['txt', text('text/plain; charset=utf-8')],
	['md', text('text/markdown; charset=utf-8')],
	['csv', text('text/csv; charset=utf-8')],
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
 * What the content of a file with this name must be, or null when the extension is not allowed.
 */
export function allowedFileTypeOf(name: string): ExpectedContent | null {
	const extension = fileExtensionOf(name);

	if (extension === null) {
		return null;
	}

	return ALLOWED_FILE_TYPES.get(extension) ?? null;
}

/**
 * The Content-Type a file of this type is stored and served with.
 */
export function contentTypeOf(expected: ExpectedContent): string {
	return expected.kind === 'binary' ? expected.mime : expected.contentType;
}

function binary(mime: string): ExpectedContent {
	return { kind: 'binary', mime };
}

function text(contentType: string): ExpectedContent {
	return { kind: 'text', contentType };
}
