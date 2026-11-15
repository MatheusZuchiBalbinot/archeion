import { z } from 'zod';

import { STORAGE_KEYS } from '@/constants/archeion';

// What the editor held when the session ended: the text, the file and the version it was read from.
export type TextDraft = {
	readonly fileId: string;
	readonly baseUpdatedAt: string;
	readonly text: string;
};

// Long enough to sign in again, short enough that the text does not wait in a shared computer's tab.
const DRAFT_KEEP_MS = 30 * 60_000;

const keptDraftSchema = z.object({ fileId: z.string(), baseUpdatedAt: z.iso.datetime(), text: z.string(), keptAt: z.number() });

/**
 * Keeps the editor's text for the sign-in that follows a session's end. sessionStorage, not
 * localStorage: it never outlives the tab, and it is written only then, never while typing. It is
 * dropped past half an hour and by signing out. With blocked storage the text is lost as before.
 */
export function keepTextDraft(draft: TextDraft): void {
	try {
		sessionStorage.setItem(STORAGE_KEYS.textDraft, JSON.stringify({ ...draft, keptAt: Date.now() }));
	} catch {
		// Nothing to do: the storage is blocked or full, and the session already ended.
	}
}

// The draft kept for this file, or null. What comes back was in the browser's hands: checked first.
export function readTextDraft(fileId: string): TextDraft | null {
	try {
		const kept = sessionStorage.getItem(STORAGE_KEYS.textDraft);
		const parsed = keptDraftSchema.safeParse(kept === null ? null : JSON.parse(kept));

		if (!parsed.success) {
			return null;
		}

		const { keptAt, ...draft } = parsed.data;
		const isFresh = Date.now() - keptAt <= DRAFT_KEEP_MS;

		return isFresh && draft.fileId === fileId ? draft : null;
	} catch {
		return null;
	}
}

export function forgetTextDraft(): void {
	try {
		sessionStorage.removeItem(STORAGE_KEYS.textDraft);
	} catch {
		// Nothing to do: with blocked storage nothing was kept.
	}
}
