import { useState } from 'react';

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
 * Whether the preview is in its editor, and the question asked before unsaved changes are lost.
 */
export function useEditGuard(): EditGuard {
	const [isEditing, setIsEditing] = useState(false);
	const [isDirty, setIsDirty] = useState(false);
	const [pendingLeave, setPendingLeave] = useState<(() => void) | null>(null);

	function leave(action: () => void): void {
		if (isEditing && isDirty) {
			setPendingLeave(() => action);

			return;
		}

		setIsEditing(false);
		action();
	}

	function discardAndLeave(): void {
		const action = pendingLeave;

		setPendingLeave(null);
		setIsDirty(false);
		setIsEditing(false);
		action?.();
	}

	return {
		isEditing,
		hasPendingLeave: pendingLeave !== null,
		startEditing: () => setIsEditing(true),
		finishEditing: () => setIsEditing(false),
		setIsDirty,
		leave,
		discardAndLeave,
		stay: () => setPendingLeave(null),
	};
}
