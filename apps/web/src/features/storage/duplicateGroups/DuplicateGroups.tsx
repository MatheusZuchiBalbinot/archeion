import { Copy } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { NODE_KIND, type StorageInsights } from '@archeion/shared';

import DriveItems, { type EmptyState } from '@/features/drive/driveItems/DriveItems';
import { fromLocatedNode } from '@/features/items/driveItem';
import type { Selection } from '@/features/selection/useSelection';
import { formatBytes } from '@/lib/formatBytes';
import { localeOf } from '@/lib/locale';

import { readyListing } from '../storageListing';
import styles from './DuplicateGroups.module.css';

type DuplicateGroup = StorageInsights['duplicates'][number];

type DuplicateGroupsProps = {
	readonly groups: ReadonlyArray<DuplicateGroup>;
	// The page's selection, kept to one group's files.
	readonly selectionOf: (group: DuplicateGroup) => Selection;
};

type DuplicateGroupItemsProps = {
	readonly group: DuplicateGroup;
	readonly selection: Selection;
	readonly empty: EmptyState;
};

export default function DuplicateGroups({ groups, selectionOf }: DuplicateGroupsProps): ReactElement {
	const { t } = useTranslation();
	const empty: EmptyState = { icon: Copy, title: t('storagePage.duplicates.empty'), text: t('storagePage.duplicates.emptyHint') };

	if (groups.length === 0) {
		return <DriveItems caption="" listing={readyListing([])} extraColumns={[]} sorting={null} selection={null} empty={empty} groupBy="none" />;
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

	return (
		<div className={styles.duplicateGroup}>
			<h3 className={styles.duplicateGroupTitle}>{caption}</h3>
			<DriveItems caption={caption} listing={listing} extraColumns={['location']} sorting={null} selection={selection} empty={empty} groupBy="none" />
		</div>
	);
}
