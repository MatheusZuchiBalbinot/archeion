import { Download, FolderInput, LibraryBig, Star, StarOff, Trash2, X } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { NODE_KIND, type NodeDto } from '@archeion/shared';

import IconButton from '@/components/ui/IconButton';
import { ICON_SIZE } from '@/constants/archeion';
import { cx } from '@/lib/cx';
import bulkBarStyles from '@/styles/modules/bulkBar.module.css';

export type BulkBarProps = {
	readonly selected: ReadonlyArray<NodeDto>;
	readonly onStar: () => void;
	// Each selected file on its own: a folder has no single file to save.
	readonly onDownload: () => void;
	readonly onMove: () => void;
	readonly onCollect: () => void;
	readonly onTrash: () => void;
	readonly onClear: () => void;
};

export default function BulkBar({ selected, onStar, onDownload, onMove, onCollect, onTrash, onClear }: BulkBarProps): ReactElement {
	const { t } = useTranslation();
	const isUnstarring = selected.every((node) => node.isStarred);
	const hasFiles = selected.some((node) => node.kind === NODE_KIND.file);
	const hasFolders = selected.some((node) => node.kind === NODE_KIND.folder);

	return (
		<section className={bulkBarStyles.bulkBar} aria-label={t('bulk.label')}>
			<IconButton label={t('bulk.clear')} icon={X} onClick={onClear} />
			<p className={bulkBarStyles.bulkCount}>{t('bulk.selected', { count: selected.length })}</p>
			<div className={bulkBarStyles.bulkActions}>
				<button type="button" className="button button-quiet" onClick={onStar}>
					{isUnstarring ? <StarOff size={ICON_SIZE.md} aria-hidden="true" /> : <Star size={ICON_SIZE.md} aria-hidden="true" />}
					{t(isUnstarring ? 'bulk.unstar' : 'bulk.star')}
				</button>
				{hasFiles && (
					<button type="button" className="button button-quiet" onClick={onDownload}>
						<Download size={ICON_SIZE.md} aria-hidden="true" />
						{t(hasFolders ? 'bulk.downloadFilesOnly' : 'bulk.download')}
					</button>
				)}
				<button type="button" className="button button-quiet" onClick={onMove}>
					<FolderInput size={ICON_SIZE.md} aria-hidden="true" />
					{t('bulk.move')}
				</button>
				<button type="button" className="button button-quiet" onClick={onCollect}>
					<LibraryBig size={ICON_SIZE.md} aria-hidden="true" />
					{t('bulk.collect')}
				</button>
				<button type="button" className={cx('button button-quiet', bulkBarStyles.bulkDanger)} onClick={onTrash}>
					<Trash2 size={ICON_SIZE.md} aria-hidden="true" />
					{t('bulk.trash')}
				</button>
			</div>
		</section>
	);
}
