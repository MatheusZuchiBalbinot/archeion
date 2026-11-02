import { Clock, HardDrive } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { STALE_FILE_DAYS, type LocatedNode, type StorageInsights } from '@archeion/shared';

import BulkBar from '@/components/drive/BulkBar';
import DetailsPanel from '@/components/drive/DetailsPanel';
import { pickDetailsSubject } from '@/components/drive/detailsSubject';
import DetailsToggle from '@/components/drive/DetailsToggle';
import { fromLocatedNode } from '@/components/drive/driveItem';
import DriveItems from '@/components/drive/DriveItems';
import NodeDialogs from '@/components/drive/NodeDialogs';
import { useBulkSelection, type BulkSelectionInput } from '@/components/drive/useBulkSelection';
import { useDetailsPanel } from '@/components/drive/useDetailsPanel';
import { useNodeActions, type NodeDialog } from '@/components/drive/useNodeActions';
import ViewModeToggle from '@/components/drive/ViewModeToggle';
import { useEscapeKey } from '@/components/ui/useEscapeKey';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

import DuplicateGroups from './components/DuplicateGroups';
import SpaceByFolder from './components/SpaceByFolder';
import StorageOverview from './components/StorageOverview';
import StorageSection from './components/StorageSection';
import { useStorageInsights } from './hooks/useStorageInsights';
import { listingOf } from './storageListing';

/**
 * Where the space goes: what it is made of and what could be freed, an audit by the assistant, the
 * folders that take the most, the largest files, likely copies and files left untouched for
 * months, each with the usual actions to clean them up.
 */
// oxlint-disable-next-line complexity -- Over the limit before the limit came in: split it the next time it changes.
export default function StoragePage(): ReactElement {
	const { t } = useTranslation();
	const [dialog, setDialog] = useState<NodeDialog | null>(null);
	const details = useDetailsPanel();
	const storage = useStorageInsights();
	const located = storage.status === 'ready' ? uniqueItemsOf(storage.insights) : [];
	const nodes = located.map((item) => item.node);
	const actions = useNodeActions({ openDialog: setDialog, showDetails: details.show, items: nodes });
	// One selection for the page, so the bar acts on files picked in any list; each list's "select
	// all" stays inside it.
	const bulkSelectionInput: BulkSelectionInput = {
		nodes,
		isDialogOpen: dialog !== null || details.isOpen,
		onMove: (moving) => setDialog({ type: 'move', nodes: moving }),
		onCollect: (collecting) => setDialog({ type: 'collect', nodes: collecting }),
	};
	const { within, selected, bulkBar } = useBulkSelection(bulkSelectionInput);
	const detailsSubject = pickDetailsSubject({ pickedId: details.pickedId, selected, items: located.map(fromLocatedNode), fallback: null });
	const insights = storage.status === 'ready' ? storage.insights : null;
	const largestSelection = within(insights?.largest.map(nodeOf) ?? []);
	const staleSelection = within(insights?.stale.map(nodeOf) ?? []);
	const largestEmpty = { icon: HardDrive, title: t('storagePage.largest.empty'), text: t('storagePage.largest.emptyHint') };
	const staleEmpty = { icon: Clock, title: t('storagePage.stale.empty'), text: t('storagePage.stale.emptyHint', { days: STALE_FILE_DAYS }) };
	const largestListing = listingOf(storage, (insights) => insights.largest);
	const staleListing = listingOf(storage, (insights) => insights.stale);

	useDocumentTitle(t('storagePage.title'));
	useEscapeKey(details.isOpen && dialog === null, details.close);

	return (
		<>
			<div className="page-header">
				<div className="page-heading">
					<p className="page-eyebrow">{t('nav.sections.library')}</p>
					<h1 tabIndex={-1} className="page-title">
						{t('storagePage.title')}
					</h1>
					<p className="page-desc">{t('storagePage.description')}</p>
				</div>
				<div className="page-actions">
					<ViewModeToggle />
					<DetailsToggle details={details} />
				</div>
			</div>
			<div className="page-body" data-details={details.isOpen ? '' : undefined}>
				<div className="storage-sections">
					{bulkBar !== null && <BulkBar {...bulkBar} />}
					{storage.status !== 'failed' && <StorageOverview insights={insights} />}
					{storage.status === 'ready' && storage.insights.byFolder.length > 0 && (
						<StorageSection title={t('storagePage.byFolder.title')} description={t('storagePage.byFolder.description')}>
							<SpaceByFolder spaces={storage.insights.byFolder} />
						</StorageSection>
					)}
					{/* Not while loading: the folders' section comes in above it, and would push it down. */}
					{storage.status !== 'loading' && (
						<StorageSection title={t('storagePage.largest.title')} description={t('storagePage.largest.description')}>
							<DriveItems
								caption={t('storagePage.largest.title')}
								listing={largestListing}
								actions={actions}
								extraColumns={['location']}
								sorting={null}
								selection={largestSelection}
								empty={largestEmpty}
								groupBy="none"
							/>
						</StorageSection>
					)}
					{storage.status === 'ready' && (
						<StorageSection title={t('storagePage.duplicates.title')} description={t('storagePage.duplicates.description')}>
							<DuplicateGroups groups={storage.insights.duplicates} actions={actions} selectionOf={(group) => within(group.items.map(nodeOf))} />
						</StorageSection>
					)}
					{storage.status === 'ready' && (
						<StorageSection title={t('storagePage.stale.title')} description={t('storagePage.stale.description', { days: STALE_FILE_DAYS })}>
							<DriveItems
								caption={t('storagePage.stale.title')}
								listing={staleListing}
								actions={actions}
								extraColumns={['location']}
								sorting={null}
								selection={staleSelection}
								empty={staleEmpty}
								groupBy="none"
							/>
						</StorageSection>
					)}
				</div>
				{details.isOpen && <DetailsPanel subject={detailsSubject} actions={actions} onClose={details.close} />}
			</div>
			<NodeDialogs dialog={dialog} onClose={() => setDialog(null)} />
		</>
	);
}

// Every file on the page once, in the order shown: a large old file is in two lists, but the
// preview walks it once.
function uniqueItemsOf(insights: StorageInsights): ReadonlyArray<LocatedNode> {
	const all = [...insights.largest, ...insights.duplicates.flatMap((group) => group.items), ...insights.stale];
	const byId = new Map(all.map((item) => [item.node.id, item]));

	return [...byId.values()];
}

function nodeOf(item: LocatedNode): LocatedNode['node'] {
	return item.node;
}
