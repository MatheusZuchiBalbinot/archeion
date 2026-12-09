import { Download, FolderInput, LibraryBig, Link2, PencilLine, Star, StarOff, Trash2, X } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { NODE_KIND, type NodeDto } from '@archeion/shared';

import BusyButton from '@/components/ui/BusyButton';
import IconButton from '@/components/ui/IconButton';
import { ICON_SIZE } from '@/constants/archeion';
import { useItemActions } from '@/features/items/nodeActionsContext';
import { cx } from '@/lib/cx';
import bulkBarStyles from '@/styles/modules/bulkBar.module.css';

// Every loaded item is selected and the list goes on: the offer to take the rest too.
export type WholeListChoice = {
	readonly loadedCount: number;
	readonly isLoading: boolean;
	readonly onSelect: () => void;
};

export type BulkBarProps = {
	readonly selected: ReadonlyArray<NodeDto>;
	readonly onStar: () => void;
	// Each selected file on its own: a folder has no single file to save.
	readonly onDownload: () => void;
	readonly onMove: () => void;
	readonly onCollect: () => void;
	readonly onTrash: () => void;
	readonly onClear: () => void;
	readonly wholeList: WholeListChoice | null;
};

export default function BulkBar({
	selected,
	onStar,
	onDownload,
	onMove,
	onCollect,
	onTrash,
	onClear,
	wholeList,
}: BulkBarProps): ReactElement {
	const { t } = useTranslation();
	const isUnstarring = selected.every((node) => node.isStarred);
	const hasFiles = selected.some((node) => node.kind === NODE_KIND.file);
	const hasFolders = selected.some((node) => node.kind === NODE_KIND.folder);
	// One item alone: what only one can take, as its row's menu offers.
	const only = selected.length === 1 ? (selected[0] ?? null) : null;

	return (
		<section className={bulkBarStyles.bulkBar} aria-label={t('bulk.label')}>
			<IconButton label={t('bulk.clear')} icon={X} onClick={onClear} />
			<p className={bulkBarStyles.bulkCount}>{t('bulk.selected', { count: selected.length })}</p>
			<div className={bulkBarStyles.bulkActions}>
				<button type="button" className="button button-quiet" onClick={onStar}>
					{isUnstarring ? (
						<StarOff size={ICON_SIZE.md} aria-hidden="true" />
					) : (
						<Star size={ICON_SIZE.md} aria-hidden="true" />
					)}
					{t(isUnstarring ? 'bulk.unstar' : 'bulk.star')}
				</button>
				{hasFiles && (
					<button type="button" className="button button-quiet" onClick={onDownload}>
						<Download size={ICON_SIZE.md} aria-hidden="true" />
						{t(hasFolders ? 'bulk.downloadFilesOnly' : 'bulk.download')}
					</button>
				)}
				{only !== null && <SingleItemActions node={only} />}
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
			{wholeList !== null && (
				<p className={bulkBarStyles.bulkWholeList} role="status">
					{t('bulk.onlyLoaded', { count: wholeList.loadedCount })}
					<BusyButton className="button button-quiet" isBusy={wholeList.isLoading} onClick={wholeList.onSelect}>
						{t('bulk.selectWholeList')}
					</BusyButton>
				</p>
			)}
		</section>
	);
}

function SingleItemActions({ node }: { readonly node: NodeDto }): ReactElement {
	const { t } = useTranslation();
	const actions = useItemActions();

	return (
		<>
			<button type="button" className="button button-quiet" onClick={() => actions.onRename(node)}>
				<PencilLine size={ICON_SIZE.md} aria-hidden="true" />
				{t('folders.rename')}
			</button>
			{node.kind === NODE_KIND.file && (
				<button type="button" className="button button-quiet" onClick={() => actions.onShare(node)}>
					<Link2 size={ICON_SIZE.md} aria-hidden="true" />
					{t('shares.share')}
				</button>
			)}
		</>
	);
}
