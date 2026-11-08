import { useEffect, useRef, useState } from 'react';
import { useBlocker } from 'react-router';

import { STATUS } from '@/constants/archeion';
import { useLatest } from '@/hooks/useLatest';
import { useWarnBeforeUnload } from '@/hooks/useWarnBeforeUnload';

export type EditGuard = {
	readonly isEditing: boolean;
	// Where the person wanted to go while the editor had changes, until they confirm or stay.
	readonly hasPendingLeave: boolean;
	readonly startEditing: () => void;
	readonly finishEditing: () => void;
	readonly setIsDirty: (isDirty: boolean) => void;
	// Leaving the file (another one, or closing) asks first when the editor has unsaved changes.
	readonly leave: (action: () => void) => void;
	readonly discardAndLeave: () => void;
	readonly stay: () => void;
};

/**
 * Whether the preview is in its editor, and the question asked before unsaved changes are lost:
 * on leaving the file inside the preview, on a navigation of the app (the browser's Back included),
 * and, through the browser's own prompt, on reloading or closing the tab.
 */
export function useEditGuard(startsEditing: boolean): EditGuard {
	const [isEditing, setIsEditing] = useState(startsEditing);
	const [isDirty, setIsDirty] = useState(false);
	const [pendingLeave, setPendingLeave] = useState<(() => void) | null>(null);
	const hasUnsavedChanges = isEditing && isDirty;
	// Read at the moment of the navigation, which can come in the same click that discards.
	const hasUnsavedRef = useLatest(hasUnsavedChanges);
	const isDiscardingRef = useRef(false);
	const blocker = useBlocker(() => hasUnsavedRef.current && !isDiscardingRef.current);
	// A navigation of the app held back asks the same question as leaving the file.
	const isNavigationBlocked = blocker.state === STATUS.blocked;

	useWarnBeforeUnload(hasUnsavedChanges);

	// A new edit starts guarded again.
	useEffect(() => {
		if (hasUnsavedChanges) {
			isDiscardingRef.current = false;
		}
	}, [hasUnsavedChanges]);

	function leave(action: () => void): void {
		if (hasUnsavedChanges) {
			setPendingLeave(() => action);

			return;
		}

		setIsEditing(false);
		action();
	}

	function discardAndLeave(): void {
		const action = pendingLeave;

		isDiscardingRef.current = true;
		setPendingLeave(null);
		setIsDirty(false);
		setIsEditing(false);

		if (isNavigationBlocked) {
			blocker.proceed();

			return;
		}

		action?.();
	}

	function stay(): void {
		setPendingLeave(null);

		if (isNavigationBlocked) {
			blocker.reset();
		}
	}

	return {
		isEditing,
		hasPendingLeave: pendingLeave !== null || isNavigationBlocked,
		startEditing: () => setIsEditing(true),
		finishEditing: () => setIsEditing(false),
		setIsDirty,
		leave,
		discardAndLeave,
		stay,
	};
}
