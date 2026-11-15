import { useEffect, useId, useRef, type ReactElement, type ReactNode, type SyntheticEvent } from 'react';

import { useBackdropDismiss } from './useBackdropDismiss';
import { useModalDialog } from './useModalDialog';

type DialogProps = {
	// "wide" for content that needs the screen, such as an image.
	readonly size?: 'regular' | 'wide';
	readonly title: string;
	// Focus starts on the title instead of the first control: for a dialog whose first control an
	// Enter or a Space would press by mistake, as the preview's "Next".
	readonly shouldStartOnTitle?: boolean;
	readonly onClose: () => void;
	readonly children: ReactNode;
};

/**
 * Open while mounted: the parent closes it by not rendering it, and Escape or a click on the
 * backdrop asks it to through `onClose`.
 */
export default function Dialog({ title, shouldStartOnTitle = false, onClose, children, size = 'regular' }: DialogProps): ReactElement {
	const dialogRef = useRef<HTMLDialogElement>(null);
	const titleRef = useRef<HTMLHeadingElement>(null);
	const titleId = useId();

	useModalDialog(dialogRef);
	useBackdropDismiss(dialogRef, onClose);

	// After the modal opens, which moves focus to the first control.
	useEffect(() => {
		if (!shouldStartOnTitle) {
			return;
		}

		titleRef.current?.focus();
	}, [shouldStartOnTitle]);

	// Escape: the parent decides, so React state and the open dialog never disagree.
	function handleCancel(event: SyntheticEvent<HTMLDialogElement>): void {
		event.preventDefault();
		onClose();
	}

	return (
		<dialog ref={dialogRef} className="app-dialog" data-size={size} aria-modal="true" aria-labelledby={titleId} onCancel={handleCancel}>
			<h2 ref={titleRef} id={titleId} tabIndex={shouldStartOnTitle ? -1 : undefined}>
				{title}
			</h2>
			{children}
		</dialog>
	);
}
