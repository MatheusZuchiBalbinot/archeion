import { RotateCcw, Trash2, X } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import IconButton from '@/components/ui/IconButton';
import { ICON_SIZE } from '@/constants/archeion';
import { cx } from '@/lib/cx';
import bulkBarStyles from '@/styles/modules/bulkBar.module.css';

type TrashBulkBarProps = {
	readonly count: number;
	readonly onRestore: () => void;
	readonly onDelete: () => void;
	readonly onClear: () => void;
};

export default function TrashBulkBar({ count, onRestore, onDelete, onClear }: TrashBulkBarProps): ReactElement {
	const { t } = useTranslation();

	return (
		<section className={bulkBarStyles.bulkBar} aria-label={t('bulk.label')}>
			<IconButton label={t('bulk.clear')} icon={X} onClick={onClear} />
			<p className={bulkBarStyles.bulkCount}>{t('bulk.selected', { count })}</p>
			<div className={bulkBarStyles.bulkActions}>
				<button type="button" className="button button-quiet" onClick={onRestore}>
					<RotateCcw size={ICON_SIZE.md} aria-hidden="true" />
					{t('trash.restore')}
				</button>
				<button type="button" className={cx('button button-quiet', bulkBarStyles.bulkDanger)} onClick={onDelete}>
					<Trash2 size={ICON_SIZE.md} aria-hidden="true" />
					{t('trash.deleteForever.open')}
				</button>
			</div>
		</section>
	);
}
