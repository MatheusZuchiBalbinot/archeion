import { useEffect, type RefObject } from 'react';

/**
 * Opens the `<dialog>` as modal while the component is mounted. The browser then traps Tab
 * inside it, makes the page behind inert and turns Escape into a `cancel` event. On unmount,
 * focus goes back to what had it before, usually the button that opened the dialog.
 */
export function useModalDialog(dialogRef: RefObject<HTMLDialogElement | null>): void {
	useEffect(() => {
		const dialog = dialogRef.current;
		const previouslyFocused = document.activeElement;

		dialog?.showModal();

		return () => {
			dialog?.close();

			if (previouslyFocused instanceof HTMLElement) {
				previouslyFocused.focus();
			}
		};
	}, [dialogRef]);
}
