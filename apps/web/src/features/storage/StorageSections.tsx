import { Clock, FileWarning, HardDrive } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { STALE_FILE_DAYS, type LocatedNode, type NodeDto } from '@archeion/shared';

import { STATUS, STORAGE_ANCHOR } from '@/constants/archeion';
import DriveItems, { type DriveItemsListing, type EmptyState } from '@/features/drive/driveItems/DriveItems';
import type { BulkSelection } from '@/features/selection/useBulkSelection';
import type { Selection } from '@/features/selection/useSelection/useSelection';

import DuplicateGroups from './duplicateGroups/DuplicateGroups';
import SpaceByFolder from './spaceByFolder/SpaceByFolder';
import StorageOverview from './storageOverview/StorageOverview';
import StorageSection from './storageSection/StorageSection';
import { listingOf } from './storageListing';
import type { StorageInsightsState } from './useStorageInsights';

type StorageSectionsProps = {
	readonly storage: StorageInsightsState;
	readonly within: BulkSelection['within'];
};

type FileListSectionProps = {
	readonly title: string;
	readonly description: string;
	readonly listing: DriveItemsListing;
	readonly selection: Selection;
	readonly empty: () => EmptyState;
	readonly anchorId: string | null;
};

export default function StorageSections({ storage, within }: StorageSectionsProps): ReactElement {
	const { t } = useTranslation();
	const insights = storage.status === STATUS.ready ? storage.insights : null;
	const hasFolders = insights !== null && insights.byFolder.length > 0;
	const largestEmpty = {
		icon: HardDrive,
		title: t('storagePage.largest.empty'),
		text: t('storagePage.largest.emptyHint'),
	};
	// Shown only when there is something to say: most drives have nothing unreadable.
	const hasUnreadable = insights !== null && insights.unreadable.length > 0;
	const unreadableEmpty = {
		icon: FileWarning,
		title: t('storagePage.unreadable.title'),
		text: t('storagePage.unreadable.description'),
	};
	const staleEmpty = {
		icon: Clock,
		title: t('storagePage.stale.empty'),
		text: t('storagePage.stale.emptyHint', { days: STALE_FILE_DAYS }),
	};

	return (
		<>
			{storage.status !== STATUS.failed && <StorageOverview insights={insights} />}
			{hasFolders && (
				<StorageSection
					title={t('storagePage.byFolder.title')}
					description={t('storagePage.byFolder.description')}
					anchorId={null}
				>
					<SpaceByFolder spaces={insights.byFolder} />
				</StorageSection>
			)}
			{/* Not while loading: the folders' section comes in above it, and would push it down. */}
			{storage.status !== STATUS.loading && (
				<FileListSection
					title={t('storagePage.largest.title')}
					description={t('storagePage.largest.description')}
					listing={listingOf(storage, (ready) => ready.largest)}
					selection={within(nodesOf(insights?.largest))}
					empty={() => largestEmpty}
					anchorId={null}
				/>
			)}
			{insights !== null && (
				<StorageSection
					title={t('storagePage.duplicates.title')}
					description={t('storagePage.duplicates.description')}
					anchorId={STORAGE_ANCHOR.copies}
				>
					<DuplicateGroups groups={insights.duplicates} selectionOf={(group) => within(nodesOf(group.items))} />
				</StorageSection>
			)}
			{insights !== null && (
				<FileListSection
					title={t('storagePage.stale.title')}
					description={t('storagePage.stale.description', { days: STALE_FILE_DAYS })}
					listing={listingOf(storage, (ready) => ready.stale)}
					selection={within(nodesOf(insights.stale))}
					empty={() => staleEmpty}
					anchorId={STORAGE_ANCHOR.stale}
				/>
			)}
			{hasUnreadable && (
				<FileListSection
					title={t('storagePage.unreadable.title')}
					description={t('storagePage.unreadable.description')}
					listing={listingOf(storage, (ready) => ready.unreadable)}
					selection={within(nodesOf(insights.unreadable))}
					empty={() => unreadableEmpty}
					anchorId={null}
				/>
			)}
		</>
	);
}

function FileListSection({
	title,
	description,
	listing,
	selection,
	empty,
	anchorId,
}: FileListSectionProps): ReactElement {
	return (
		<StorageSection title={title} description={description} anchorId={anchorId}>
			<DriveItems
				caption={title}
				listing={listing}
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
