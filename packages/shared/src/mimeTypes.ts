const OFFICE_MIME_PREFIX = 'application/vnd.openxmlformats-officedocument';

// Every media type the app names, in one place: the accepted files, what the API and storage send,
// and the parts inside an Office file.
export const MIME_TYPE = {
	pdf: 'application/pdf',
	png: 'image/png',
	jpeg: 'image/jpeg',
	gif: 'image/gif',
	webp: 'image/webp',
	mp4: 'video/mp4',
	webm: 'video/webm',
	quickTime: 'video/quicktime',
	mp3: 'audio/mpeg',
	m4a: 'audio/x-m4a',
	odt: 'application/vnd.oasis.opendocument.text',
	ods: 'application/vnd.oasis.opendocument.spreadsheet',
	svg: 'image/svg+xml',
	zip: 'application/zip',
	json: 'application/json',
	// Server-sent events: what an assistant turn streams as it runs.
	eventStream: 'text/event-stream',
	xml: 'application/xml',
	octetStream: 'application/octet-stream',
	plainText: 'text/plain',
	markdown: 'text/markdown',
	csv: 'text/csv',
	docx: `${OFFICE_MIME_PREFIX}.wordprocessingml.document`,
	xlsx: `${OFFICE_MIME_PREFIX}.spreadsheetml.sheet`,
	pptx: `${OFFICE_MIME_PREFIX}.presentationml.presentation`,
	officeRelationshipsPart: 'application/vnd.openxmlformats-package.relationships+xml',
	docxMainPart: `${OFFICE_MIME_PREFIX}.wordprocessingml.document.main+xml`,
	xlsxWorkbookPart: `${OFFICE_MIME_PREFIX}.spreadsheetml.sheet.main+xml`,
	xlsxWorksheetPart: `${OFFICE_MIME_PREFIX}.spreadsheetml.worksheet+xml`,
	xlsxSharedStringsPart: `${OFFICE_MIME_PREFIX}.spreadsheetml.sharedStrings+xml`,
} as const;

/**
 * A text type with its encoding, as the API sends it and storage keeps it.
 */
export function utf8ContentType(mime: string): string {
	return `${mime}; charset=utf-8`;
}
