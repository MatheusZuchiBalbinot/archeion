import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { LocatedNode, StorageInsights } from '@archeion/shared';

import DetailsPanel from '@/components/details/DetailsPanel/DetailsPanel';
import { pickDetailsSubject } from '@/components/details/detailsSubject/detailsSubject';
import DetailsToggle from '@/components/details/DetailsToggle/DetailsToggle';
import { useDetailsPanel } from '@/components/details/useDetailsPanel/useDetailsPanel';
import NodeDialogs from '@/components/nodeDialogs/NodeDialogs/NodeDialogs';
import { fromLocatedNode } from '@/components/nodes/driveItem/driveItem';
import { useNodeActions, type NodeDialog } from '@/components/nodes/useNodeActions/useNodeActions';
import BulkBar from '@/components/selection/BulkBar/BulkBar';
import { useBulkSelection, type BulkSelectionInput } from '@/components/selection/useBulkSelection/useBulkSelection';
import ViewModeToggle from '@/components/viewMode/ViewModeToggle/ViewModeToggle';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useEscapeKey } from '@/hooks/useEscapeKey';

import StorageSections from '../StorageSections/StorageSections';
import { useStorageInsights } from '../useStorageInsights/useStorageInsights';

/**
 * Where the space goes: what it is made of and what could be freed, an audit by the assistant, the
 * folders that take the most, the largest files, likely copies and files left untouched for
 * months, each with the usual actions to clean them up.
 */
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
					<StorageSections storage={storage} actions={actions} within={within} />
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
