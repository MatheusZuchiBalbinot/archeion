import { Clock, HardDrive } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { STALE_FILE_DAYS, type LocatedNode, type NodeDto } from '@archeion/shared';

import DriveItems, { type DriveItemsListing, type EmptyState } from '@/components/drive/DriveItems/DriveItems';
import type { NodeActions } from '@/components/nodes/nodeActions/nodeActions';
import type { BulkSelection } from '@/components/selection/useBulkSelection/useBulkSelection';
import type { Selection } from '@/components/selection/useSelection/useSelection';

import DuplicateGroups from '../DuplicateGroups/DuplicateGroups';
import SpaceByFolder from '../SpaceByFolder/SpaceByFolder';
import { listingOf } from '../storageListing/storageListing';
import StorageOverview from '../StorageOverview/StorageOverview';
import StorageSection from '../StorageSection/StorageSection';
import type { StorageInsightsState } from '../useStorageInsights/useStorageInsights';

type StorageSectionsProps = {
	readonly storage: StorageInsightsState;
	readonly actions: NodeActions;
	readonly within: BulkSelection['within'];
};

type FileListSectionProps = {
	readonly title: string;
	readonly description: string;
	readonly listing: DriveItemsListing;
	readonly actions: NodeActions;
	readonly selection: Selection;
	readonly empty: EmptyState;
};

/**
 * The page's sections in order: what the space is made of, the folders, the largest files, likely
 * copies and the files left untouched.
 */
export default function StorageSections({ storage, actions, within }: StorageSectionsProps): ReactElement {
	const { t } = useTranslation();
	const insights = storage.status === 'ready' ? storage.insights : null;
	const hasFolders = insights !== null && insights.byFolder.length > 0;
	const largestEmpty = { icon: HardDrive, title: t('storagePage.largest.empty'), text: t('storagePage.largest.emptyHint') };
	const staleEmpty = { icon: Clock, title: t('storagePage.stale.empty'), text: t('storagePage.stale.emptyHint', { days: STALE_FILE_DAYS }) };

	return (
		<>
			{storage.status !== 'failed' && <StorageOverview insights={insights} />}
			{hasFolders && (
				<StorageSection title={t('storagePage.byFolder.title')} description={t('storagePage.byFolder.description')}>
					<SpaceByFolder spaces={insights.byFolder} />
				</StorageSection>
			)}
			{/* Not while loading: the folders' section comes in above it, and would push it down. */}
			{storage.status !== 'loading' && (
				<FileListSection
					title={t('storagePage.largest.title')}
					description={t('storagePage.largest.description')}
					listing={listingOf(storage, (ready) => ready.largest)}
					actions={actions}
					selection={within(nodesOf(insights?.largest))}
					empty={largestEmpty}
				/>
			)}
			{insights !== null && (
				<StorageSection title={t('storagePage.duplicates.title')} description={t('storagePage.duplicates.description')}>
					<DuplicateGroups groups={insights.duplicates} actions={actions} selectionOf={(group) => within(nodesOf(group.items))} />
				</StorageSection>
			)}
			{insights !== null && (
				<FileListSection
					title={t('storagePage.stale.title')}
					description={t('storagePage.stale.description', { days: STALE_FILE_DAYS })}
					listing={listingOf(storage, (ready) => ready.stale)}
					actions={actions}
					selection={within(nodesOf(insights.stale))}
					empty={staleEmpty}
				/>
			)}
		</>
	);
}

function FileListSection({ title, description, listing, actions, selection, empty }: FileListSectionProps): ReactElement {
	return (
		<StorageSection title={title} description={description}>
			<DriveItems
				caption={title}
				listing={listing}
				actions={actions}
				extraColumns={['location']}
				sorting={null}
				selection={selection}
				empty={empty}
				groupBy="none"
			/>
		</StorageSection>
	);
}

function nodesOf(items: ReadonlyArray<LocatedNode> | undefined): ReadonlyArray<NodeDto> {
	return items?.map((item) => item.node) ?? [];
}
