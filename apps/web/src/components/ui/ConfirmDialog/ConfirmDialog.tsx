import { TriangleAlert } from 'lucide-react';
import { useState, type ReactElement, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import BusyButton from '../BusyButton/BusyButton';
import Dialog from '../Dialog/Dialog';

type ConfirmDialogProps = {
	readonly title: string;
	// What will happen, naming what it happens to.
	readonly children: ReactNode;
	readonly confirmLabel: string;
	readonly onConfirm: () => Promise<void> | void;
	readonly onClose: () => void;
};

const ICON_SIZE = 20;

/**
 * Asks before something that cannot be undone. "Cancel" comes first, so it is where focus lands
 * when the dialog opens: an Enter pressed out of habit does not go ahead. The confirm button waits
 * while the action runs, so a second click does not repeat it.
 */
export default function ConfirmDialog({ title, children, confirmLabel, onConfirm, onClose }: ConfirmDialogProps): ReactElement {
	const { t } = useTranslation();
	const [isWorking, setIsWorking] = useState(false);

	async function confirm(): Promise<void> {
		setIsWorking(true);

		try {
			await onConfirm();
		} finally {
			setIsWorking(false);
		}
	}

	return (
		<Dialog title={title} onClose={onClose}>
			<div className="confirm-body">
				<span className="confirm-icon" aria-hidden="true">
					<TriangleAlert size={ICON_SIZE} />
				</span>
				<div className="confirm-text">{children}</div>
			</div>
			<div className="dialog-actions">
				<button type="button" className="button button-secondary" onClick={onClose}>
					{t('confirm.cancel')}
				</button>
				<BusyButton className="button button-danger" isBusy={isWorking} onClick={() => void confirm()}>
					{confirmLabel}
				</BusyButton>
			</div>
		</Dialog>
	);
}
