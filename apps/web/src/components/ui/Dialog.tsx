import { useId, useRef, type ReactElement, type ReactNode, type SyntheticEvent } from 'react';

import { useModalDialog } from './useModalDialog';

type DialogProps = {
	readonly title: string;
	readonly onClose: () => void;
	readonly children: ReactNode;
};

/**
 * A modal dialog on the native `<dialog>`. It is open while mounted: the parent closes it by not
 * rendering it, and Escape asks the parent to do so through `onClose`.
 */
export default function Dialog({ title, onClose, children }: DialogProps): ReactElement {
	const dialogRef = useRef<HTMLDialogElement>(null);
	const titleId = useId();

	useModalDialog(dialogRef);

	// Escape: the parent decides, so React state and the open dialog never disagree.
	function handleCancel(event: SyntheticEvent<HTMLDialogElement>): void {
		event.preventDefault();
		onClose();
	}

	return (
		<dialog ref={dialogRef} className="dialog" aria-modal="true" aria-labelledby={titleId} onCancel={handleCancel}>
			<h2 id={titleId}>{title}</h2>
			{children}
		</dialog>
	);
}
