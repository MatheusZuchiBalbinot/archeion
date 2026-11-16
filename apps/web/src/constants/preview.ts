import { PREVIEW_KIND } from '@archeion/shared';

// Reading a file on screen.

// The line breaks a CSV row can end with.
export const CHARACTER = { lineFeed: '\n', carriageReturn: '\r' } as const;

export const CONTENT_FORM = { bytes: 'bytes', text: 'text', url: 'url' } as const;

// What two versions are compared by: the file's own text, or the text the indexer read of it.
export const DIFF_SOURCE = { fileText: 'fileText', extractedText: 'extractedText' } as const;

export const DIFF_LINE = { added: 'added', removed: 'removed', same: 'same', skipped: 'skipped' } as const;

// The readers of `PREVIEW_KIND`, and `none` for a file the browser cannot show.
export const FILE_PREVIEW = { ...PREVIEW_KIND, none: 'none' } as const;

export const FIND_DIRECTION = { first: 'first', next: 'next', previous: 'previous' } as const;
