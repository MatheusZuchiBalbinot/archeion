import { useEffect } from 'react';

import { onUnauthorized } from '@/api/client';
import { useLatest } from '@/hooks/useLatest';

import { keepTextDraft, type TextDraft } from './textDraft';

/**
 * Keeps the unsaved text when a request finds the session gone, just before the app sends the
 * person to sign in again: the editor gives it back when the file opens in it after that.
 */
export function useDraftOnSessionEnd(draft: TextDraft, isDirty: boolean): void {
	const latest = useLatest({ draft, isDirty });

	useEffect(() => {
		function handleUnauthorized(): void {
			if (latest.current.isDirty) {
				keepTextDraft(latest.current.draft);
			}
		}

		return onUnauthorized(handleUnauthorized);
	}, [latest]);
}
