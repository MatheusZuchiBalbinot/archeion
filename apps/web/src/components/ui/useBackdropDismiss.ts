import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';

/**
 * Closes a modal dialog when the backdrop around it is clicked, as shadcn's dialogs do, through the
 * same `onDismiss` as Escape. Only a press that starts and ends outside the dialog's box counts: a
 * text selection dragged out of it, or Enter on a button (a click with no pointer), never closes it.
 */
export function useBackdropDismiss(dialogRef: RefObject<HTMLDialogElement | null>, onDismiss: () => void): void {
	const onDismissRef = useRef(onDismiss);

	// The latest callback without listening again on every render.
	useLayoutEffect(() => {
		onDismissRef.current = onDismiss;
	}, [onDismiss]);

	useEffect(() => {
		const dialog = dialogRef.current;

		if (dialog === null) {
			return;
		}

		let isPressOutside = false;

		function isOutside(event: MouseEvent): boolean {
			const box = dialog?.getBoundingClientRect();

			if (box === undefined || event.target !== dialog) {
				return false;
			}

			return event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom;
		}

		function handlePointerDown(event: PointerEvent): void {
			isPressOutside = isOutside(event);
		}

		function handleClick(event: MouseEvent): void {
			const isDismissal = isPressOutside && isOutside(event);

			isPressOutside = false;

			if (isDismissal) {
				onDismissRef.current();
			}
		}

		dialog.addEventListener('pointerdown', handlePointerDown);
		dialog.addEventListener('click', handleClick);

		return () => {
			dialog.removeEventListener('pointerdown', handlePointerDown);
			dialog.removeEventListener('click', handleClick);
		};
	}, [dialogRef]);
}
