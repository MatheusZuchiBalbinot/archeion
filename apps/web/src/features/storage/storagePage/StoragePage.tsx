import { type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { LocatedNode, StorageInsights } from '@archeion/shared';

import PageHeader from '@/components/ui/pageHeader/PageHeader';
import { STATUS } from '@/constants/archeion';
import DetailsPanel from '@/features/details/detailsPanel/DetailsPanel';
import { pickDetailsSubject } from '@/features/details/detailsSubject/detailsSubject';
import DetailsToggle from '@/features/details/DetailsToggle';
import { useDetailsPanel } from '@/features/details/useDetailsPanel';
import NodeDialogs from '@/features/itemDialogs/nodeDialogs/NodeDialogs';
import { fromLocatedNode } from '@/features/items/driveItem';
import { NodeActionsContext } from '@/features/items/nodeActionsContext';
import { useNodeActions } from '@/features/items/useNodeActions/useNodeActions';
import { usePageDialog } from '@/features/items/useNodeActions/usePageDialog';
import BulkBar from '@/features/selection/BulkBar';
import { useBulkSelection, type BulkSelectionInput } from '@/features/selection/useBulkSelection';
import ViewModeToggle from '@/features/viewMode/ViewModeToggle';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useEscapeKey } from '@/hooks/useEscapeKey';

import StorageSections from '../StorageSections';
import { useStorageInsights } from '../useStorageInsights';
import styles from './StoragePage.module.css';

export default function StoragePage(): ReactElement {
	const { t } = useTranslation();
	const details = useDetailsPanel();
	const storage = useStorageInsights();
	const located = storage.status === STATUS.ready ? uniqueItemsOf(storage.insights) : [];
	const nodes = located.map((item) => item.node);
	const { dialog, openDialog, closeDialog } = usePageDialog({ items: nodes, claimsUnowned: true });
	const actions = useNodeActions({ openDialog, showDetails: details.show, items: nodes });
	// One selection for the page, so the bar acts on files picked in any list; each list's "select
	// all" stays inside it.
	const bulkSelectionInput: BulkSelectionInput = {
		nodes,
		isDialogOpen: dialog !== null || details.isOpen,
		onMove: (moving) => openDialog({ type: 'move', nodes: moving }),
		onCollect: (collecting) => openDialog({ type: 'collect', nodes: collecting }),
		loadAll: null,
	};
	const { within, selected, bulkBar } = useBulkSelection(bulkSelectionInput);
	const detailsSubject = pickDetailsSubject({
		pickedId: details.pickedId,
		selected,
		items: located.map(fromLocatedNode),
		fallback: null,
	});

	useDocumentTitle(t('storagePage.title'));
	useEscapeKey(details.isOpen && dialog === null, details.close);

	return (
		<NodeActionsContext value={actions}>
			<>
				<PageHeader
					eyebrow={t('nav.sections.library')}
					title={t('storagePage.title')}
					description={t('storagePage.description')}
					actions={
						<>
							<ViewModeToggle />
							<DetailsToggle details={details} />
						</>
					}
				/>
				<div className="page-body" data-details={details.isOpen ? '' : undefined}>
					<div className={styles.storageSections}>
						{bulkBar !== null && <BulkBar {...bulkBar} />}
						<StorageSections storage={storage} within={within} />
					</div>
					{details.isOpen && <DetailsPanel subject={detailsSubject} onClose={details.close} />}
				</div>
				<NodeDialogs dialog={dialog} onClose={closeDialog} />
			</>
		</NodeActionsContext>
	);
}

// Every file on the page once, in the order shown: a large old file is in two lists, but the
// preview walks it once.
function uniqueItemsOf(insights: StorageInsights): ReadonlyArray<LocatedNode> {
	const all = [...insights.largest, ...insights.duplicates.flatMap((group) => group.items), ...insights.stale];
	const byId = new Map(all.map((item) => [item.node.id, item]));

	return [...byId.values()];
}
