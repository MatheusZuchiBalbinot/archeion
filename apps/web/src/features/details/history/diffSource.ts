import type { PreviewKind } from '@archeion/shared';

import { DIFF_SOURCE, FILE_PREVIEW } from '@/constants/archeion';

export type DiffSource = (typeof DIFF_SOURCE)[keyof typeof DIFF_SOURCE];

// A text file is compared by its own bytes, which every version keeps; a Word document or a PDF by
// the text the indexer read of each version. The other kinds have no lines to compare.
const DIFF_SOURCE_BY_KIND: Partial<Record<PreviewKind | 'none', DiffSource>> = {
	[FILE_PREVIEW.text]: DIFF_SOURCE.fileText,
	[FILE_PREVIEW.markdown]: DIFF_SOURCE.fileText,
	[FILE_PREVIEW.csv]: DIFF_SOURCE.fileText,
	[FILE_PREVIEW.docx]: DIFF_SOURCE.extractedText,
	[FILE_PREVIEW.pdf]: DIFF_SOURCE.extractedText,
};

export function diffSourceOf(kind: PreviewKind | 'none'): DiffSource | null {
	return DIFF_SOURCE_BY_KIND[kind] ?? null;
}
