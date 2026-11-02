import { Copy } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { StorageInsights } from '@archeion/shared';

import DriveItems, { type EmptyState } from '@/components/drive/DriveItems/DriveItems';
import { fromLocatedNode } from '@/components/nodes/driveItem/driveItem';
import type { NodeActions } from '@/components/nodes/nodeActions/nodeActions';
import type { Selection } from '@/components/selection/useSelection/useSelection';
import { formatBytes } from '@/lib/formatBytes';

import { readyListing } from '../storageListing/storageListing';

type DuplicateGroup = StorageInsights['duplicates'][number];

type DuplicateGroupsProps = {
	readonly groups: ReadonlyArray<DuplicateGroup>;
	readonly actions: NodeActions;
	// The page's selection, kept to one group's files.
	readonly selectionOf: (group: DuplicateGroup) => Selection;
};

type DuplicateGroupItemsProps = {
	readonly group: DuplicateGroup;
	readonly actions: NodeActions;
	readonly selection: Selection;
	readonly empty: EmptyState;
};

/**
 * Each set of files sharing a name and a size, under a line that names it, so the person compares
 * where the copies are before sending one to the trash.
 */
export default function DuplicateGroups({ groups, actions, selectionOf }: DuplicateGroupsProps): ReactElement {
	const { t } = useTranslation();
	const empty: EmptyState = { icon: Copy, title: t('storagePage.duplicates.empty'), text: t('storagePage.duplicates.emptyHint') };

	if (groups.length === 0) {
		return (
			<DriveItems
				caption=""
				listing={readyListing([])}
				actions={actions}
				extraColumns={[]}
				sorting={null}
				selection={null}
				empty={empty}
				groupBy="none"
			/>
		);
	}

	return (
		<div className="duplicate-groups">
			{groups.map((group) => (
				<DuplicateGroupItems key={group.items[0]?.node.id} group={group} actions={actions} selection={selectionOf(group)} empty={empty} />
			))}
		</div>
	);
}

function DuplicateGroupItems({ group, actions, selection, empty }: DuplicateGroupItemsProps): ReactElement {
	const { t, i18n } = useTranslation();
	const locale = i18n.resolvedLanguage ?? i18n.language;
	const first = group.items[0]?.node;
	const sizeBytes = first?.kind === 'file' ? first.sizeBytes : 0;
	const captionValues = { name: first?.name ?? '', count: group.items.length, size: formatBytes(sizeBytes, locale) };
	const caption = t('storagePage.duplicates.group', captionValues);
	const listing = readyListing(group.items.map(fromLocatedNode));

	return (
		<div className="duplicate-group">
			<h3 className="duplicate-group-title">{caption}</h3>
			<DriveItems
				caption={caption}
				listing={listing}
				actions={actions}
				extraColumns={['location']}
				sorting={null}
				selection={selection}
				empty={empty}
				groupBy="none"
			/>
		</div>
	);
}
