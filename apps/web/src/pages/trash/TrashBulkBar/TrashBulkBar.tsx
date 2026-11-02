import { RotateCcw, Trash2, X } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import IconButton from '@/components/ui/IconButton/IconButton';

type TrashBulkBarProps = {
	readonly count: number;
	readonly onRestore: () => void;
	readonly onDelete: () => void;
	readonly onClear: () => void;
};

const ICON_SIZE = 16;

/**
 * The selected items of the trash, brought back or deleted for good at once, in the same floating
 * bar as the rest of the drive.
 */
export default function TrashBulkBar({ count, onRestore, onDelete, onClear }: TrashBulkBarProps): ReactElement {
	const { t } = useTranslation();

	return (
		<section className="bulk-bar" aria-label={t('bulk.label')}>
			<IconButton label={t('bulk.clear')} icon={X} onClick={onClear} />
			<p className="bulk-count">{t('bulk.selected', { count })}</p>
			<div className="bulk-actions">
				<button type="button" className="button button-quiet" onClick={onRestore}>
					<RotateCcw size={ICON_SIZE} aria-hidden="true" />
					{t('trash.restore')}
				</button>
				<button type="button" className="button button-quiet bulk-danger" onClick={onDelete}>
					<Trash2 size={ICON_SIZE} aria-hidden="true" />
					{t('trash.deleteForever.open')}
				</button>
			</div>
		</section>
	);
}
