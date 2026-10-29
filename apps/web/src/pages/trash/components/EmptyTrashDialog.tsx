import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import Dialog from '@/components/ui/Dialog';

type EmptyTrashDialogProps = {
	readonly onConfirm: () => void;
	readonly onCancel: () => void;
};

// The one step that cannot be undone, so it asks first.
export default function EmptyTrashDialog({ onConfirm, onCancel }: EmptyTrashDialogProps): ReactElement {
	const { t } = useTranslation();

	return (
		<Dialog title={t('trash.empty.title')} onClose={onCancel}>
			<p>{t('trash.empty.warning')}</p>
			<div className="dialog-actions">
				<button type="button" className="button button-secondary" onClick={onCancel}>
					{t('trash.empty.cancel')}
				</button>
				<button type="button" className="button button-danger" onClick={onConfirm}>
					{t('trash.empty.confirm')}
				</button>
			</div>
		</Dialog>
	);
}
