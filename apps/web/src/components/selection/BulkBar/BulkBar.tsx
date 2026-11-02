import { FolderInput, LibraryBig, Star, StarOff, Trash2, X } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { NodeDto } from '@archeion/shared';

import IconButton from '@/components/ui/IconButton/IconButton';

export type BulkBarProps = {
	readonly selected: ReadonlyArray<NodeDto>;
	readonly onStar: () => void;
	readonly onMove: () => void;
	readonly onCollect: () => void;
	readonly onTrash: () => void;
	readonly onClear: () => void;
};

const ICON_SIZE = 16;

/**
 * What can be done to the selected items at once. It shows only while something is selected;
 * Escape or the close button clears the selection.
 */
export default function BulkBar({ selected, onStar, onMove, onCollect, onTrash, onClear }: BulkBarProps): ReactElement {
	const { t } = useTranslation();
	const isUnstarring = selected.every((node) => node.isStarred);

	return (
		<section className="bulk-bar" aria-label={t('bulk.label')}>
			<IconButton label={t('bulk.clear')} icon={X} onClick={onClear} />
			<p className="bulk-count">{t('bulk.selected', { count: selected.length })}</p>
			<div className="bulk-actions">
				<button type="button" className="button button-quiet" onClick={onStar}>
					{isUnstarring ? <StarOff size={ICON_SIZE} aria-hidden="true" /> : <Star size={ICON_SIZE} aria-hidden="true" />}
					{t(isUnstarring ? 'bulk.unstar' : 'bulk.star')}
				</button>
				<button type="button" className="button button-quiet" onClick={onMove}>
					<FolderInput size={ICON_SIZE} aria-hidden="true" />
					{t('bulk.move')}
				</button>
				<button type="button" className="button button-quiet" onClick={onCollect}>
					<LibraryBig size={ICON_SIZE} aria-hidden="true" />
					{t('bulk.collect')}
				</button>
				<button type="button" className="button button-quiet bulk-danger" onClick={onTrash}>
					<Trash2 size={ICON_SIZE} aria-hidden="true" />
					{t('bulk.trash')}
				</button>
			</div>
		</section>
	);
}
