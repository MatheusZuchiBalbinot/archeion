import { Copy, CopyMinus } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { NODE_KIND, type NodeDto, type StorageInsights } from '@archeion/shared';

import { ICON_SIZE } from '@/constants/archeion';
import DriveItems, { type EmptyState } from '@/features/drive/driveItems/DriveItems';
import { fromLocatedNode } from '@/features/items/driveItem';
import { useBulkActions } from '@/features/selection/useBulkActions/useBulkActions';
import type { Selection } from '@/features/selection/useSelection/useSelection';
import { formatBytes } from '@/lib/format/formatBytes';
import { localeOf } from '@/lib/format/locale';

import { readyListing } from '../storageListing';
import styles from './DuplicateGroups.module.css';

type DuplicateGroup = StorageInsights['duplicates'][number];

type DuplicateGroupsProps = {
	readonly groups: ReadonlyArray<DuplicateGroup>;
	readonly selectionOf: (group: DuplicateGroup) => Selection;
};

type DuplicateGroupItemsProps = {
	readonly group: DuplicateGroup;
	readonly selection: Selection;
	readonly empty: () => EmptyState;
};

export default function DuplicateGroups({ groups, selectionOf }: DuplicateGroupsProps): ReactElement {
	const { t } = useTranslation();
	const emptyState: EmptyState = {
		icon: Copy,
		title: t('storagePage.duplicates.empty'),
		text: t('storagePage.duplicates.emptyHint'),
	};
	const empty = (): EmptyState => emptyState;

	if (groups.length === 0) {
		return (
			<DriveItems
				caption=""
				listing={readyListing([])}
				extraColumns={[]}
				sorting={null}
				selection={null}
				empty={empty}
				groupBy="none"
			/>
		);
	}

	return (
		<div className={styles.duplicateGroups}>
			{groups.map((group) => (
				<DuplicateGroupItems key={group.items[0]?.node.id} group={group} selection={selectionOf(group)} empty={empty} />
			))}
		</div>
	);
}

function DuplicateGroupItems({ group, selection, empty }: DuplicateGroupItemsProps): ReactElement {
	const { t, i18n } = useTranslation();
	const locale = localeOf(i18n);
	const first = group.items[0]?.node;
	const sizeBytes = first?.kind === NODE_KIND.file ? first.sizeBytes : 0;
	const captionValues = { name: first?.name ?? '', count: group.items.length, size: formatBytes(sizeBytes, locale) };
	const caption = t('storagePage.duplicates.group', captionValues);
	const listing = readyListing(group.items.map(fromLocatedNode));
	const bulkActions = useBulkActions();
	const extras = olderCopiesOf(group.items.map((item) => item.node));

	return (
		<div className={styles.duplicateGroup}>
			<div className={styles.duplicateGroupHead}>
				<h3 className={styles.duplicateGroupTitle}>{caption}</h3>
				{/* To the trash, with "Undo" in the toast: nothing here deletes for good. */}
				<button
					type="button"
					className="button button-quiet"
					aria-label={t('storagePage.duplicates.keepNewestLabel', { name: first?.name ?? '' })}
					onClick={() => void bulkActions.trashAll(extras)}
				>
					<CopyMinus size={ICON_SIZE.md} aria-hidden="true" />
					{t('storagePage.duplicates.keepNewest')}
				</button>
			</div>
			<DriveItems
				caption={caption}
				listing={listing}
				extraColumns={['location']}
				sorting={null}
				selection={selection}
				empty={empty}
				groupBy="none"
			/>
		</div>
	);
}

// Every copy but the one changed last, which is the one most likely kept up to date.
function olderCopiesOf(nodes: ReadonlyArray<NodeDto>): ReadonlyArray<NodeDto> {
	const newest = nodes.reduce<NodeDto | null>(
		(kept, node) => (kept === null || node.updatedAt > kept.updatedAt ? node : kept),
		null,
	);

	return nodes.filter((node) => node !== newest);
}
