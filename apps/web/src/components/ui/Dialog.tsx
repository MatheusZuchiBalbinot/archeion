import { useId, useRef, type ReactElement, type ReactNode, type SyntheticEvent } from 'react';

import { useBackdropDismiss } from './useBackdropDismiss';
import { useModalDialog } from './useModalDialog';

type DialogProps = {
	// "wide" for content that needs the screen, such as an image.
	readonly size?: 'regular' | 'wide';
	readonly title: string;
	readonly onClose: () => void;
	readonly children: ReactNode;
};

/**
 * A modal dialog on the native `<dialog>`. It is open while mounted: the parent closes it by not
 * rendering it, and Escape or a click on the backdrop asks the parent to do so through `onClose`.
 */
export default function Dialog({ title, onClose, children, size = 'regular' }: DialogProps): ReactElement {
	const dialogRef = useRef<HTMLDialogElement>(null);
	const titleId = useId();

	useModalDialog(dialogRef);
	useBackdropDismiss(dialogRef, onClose);

	// Escape: the parent decides, so React state and the open dialog never disagree.
	function handleCancel(event: SyntheticEvent<HTMLDialogElement>): void {
		event.preventDefault();
		onClose();
	}

	return (
		<dialog ref={dialogRef} className="app-dialog" data-size={size} aria-modal="true" aria-labelledby={titleId} onCancel={handleCancel}>
			<h2 id={titleId}>{title}</h2>
			{children}
		</dialog>
	);
}
