import { fileExtensionOf } from '@archeion/shared';

// How a file can be shown without leaving the page; 'none' gets its details and a download button.
export type PreviewKind = 'image' | 'pdf' | 'docx' | 'spreadsheet' | 'text' | 'markdown' | 'csv' | 'none';

const KIND_BY_EXTENSION: ReadonlyMap<string, PreviewKind> = new Map([
	['png', 'image'],
	['jpg', 'image'],
	['jpeg', 'image'],
	['gif', 'image'],
	['webp', 'image'],
	['pdf', 'pdf'],
	['docx', 'docx'],
	['xlsx', 'spreadsheet'],
	['txt', 'text'],
	['md', 'markdown'],
	['csv', 'csv'],
]);

/**
 * How the preview shows a file, by its extension: the upload already checked that the content
 * matches it. Slides and archives have no reader here, so they get 'none'.
 */
export function previewKindOf(fileName: string): PreviewKind {
	const extension = fileExtensionOf(fileName);

	return extension === null ? 'none' : (KIND_BY_EXTENSION.get(extension) ?? 'none');
}
