import { afterEach, describe, expect, it, vi } from 'vitest';

import { keepTextDraft, readTextDraft } from './textDraft';

const DRAFT = { fileId: 'file-1', baseUpdatedAt: '2026-11-15T12:00:00.000Z', text: 'Lista de compras' };
const HALF_HOUR_MS = 30 * 60_000;

describe('textDraft', () => {
	afterEach(() => {
		vi.useRealTimers();
	});

	it('gives the text back to the same file only', () => {
		keepTextDraft(DRAFT);

		expect(readTextDraft('file-1')).toEqual(DRAFT);
		expect(readTextDraft('file-2')).toBeNull();
	});

	// A text left in a shared computer's tab would otherwise wait there until the tab closes.
	it('drops a text kept more than half an hour ago', () => {
		vi.useFakeTimers({ now: new Date('2026-11-15T12:00:00.000Z') });
		keepTextDraft(DRAFT);
		vi.setSystemTime(new Date(Date.now() + HALF_HOUR_MS + 1));

		expect(readTextDraft('file-1')).toBeNull();
	});
});
