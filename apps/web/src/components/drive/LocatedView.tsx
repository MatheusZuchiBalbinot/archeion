import { useState, type ReactElement, type ReactNode } from 'react';

import { useViewMode } from '@/components/layout/viewMode';
import ViewModeToggle from '@/components/layout/ViewModeToggle';
import { useEscapeKey } from '@/components/ui/useEscapeKey';
import type { CollectionRef } from '@/hooks/useCollectionItemActions';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useLocatedNodes, type LocatedNodes, type LocatedNodesSource } from '@/hooks/useLocatedNodes';

import BulkBar from './BulkBar';
import DetailsPanel from './DetailsPanel';
import { pickDetailsSubject } from './detailsSubject';
import DetailsToggle from './DetailsToggle';
import { fromLocatedNode, type ExtraColumn } from './driveItem';
import DriveItems, { type DriveItemsListing, type EmptyState } from './DriveItems';
import GroupSelect from './GroupSelect';
import NodeDialogs from './NodeDialogs';
import { useBulkSelection, type BulkSelectionInput } from './useBulkSelection';
import { useDetailsPanel } from './useDetailsPanel';
import { useNodeActions, type NodeDialog } from './useNodeActions';

type LocatedViewProps = {
	// The part of the drive the page belongs to, over the title, as the sidebar groups it.
	readonly eyebrow: string;
	readonly title: string;
	readonly description: string;
	readonly caption: string;
	readonly source: LocatedNodesSource;
	readonly empty: EmptyState;
	readonly extraColumns: ReadonlyArray<ExtraColumn>;
	// Controls between the heading and the items, such as the filters of a search.
	readonly toolbar?: ReactNode;
	// More results under the items, such as the matches inside files of a search.
	readonly after?: ReactNode;
	// Before the view's own buttons in the header, such as renaming the collection on screen.
	readonly headerActions?: ReactNode;
	// On a collection's page: its items can be taken out of it, ordered and made its cover from their menus.
	readonly collection?: CollectionRef;
};

/**
 * A page of items from any folder (recent, favorites, shared, search results): the same list, grid
 * and actions as a folder, with where each item is.
 */
export default function LocatedView({
	eyebrow,
	title,
	description,
	caption,
	source,
	empty,
	extraColumns,
	toolbar,
	after,
	headerActions,
	collection,
}: LocatedViewProps): ReactElement {
	const [dialog, setDialog] = useState<NodeDialog | null>(null);
	const details = useDetailsPanel();
	const { groupBy } = useViewMode();
	const located = useLocatedNodes(source);
	const nodes = located.status === 'ready' ? located.items.map((item) => item.node) : [];
	const actions = useNodeActions({ openDialog: setDialog, showDetails: details.show, items: nodes, collection });
	const bulkSelectionInput: BulkSelectionInput = {
		nodes,
		isDialogOpen: dialog !== null || details.isOpen,
		onMove: (moving) => setDialog({ type: 'move', nodes: moving }),
		onCollect: (collecting) => setDialog({ type: 'collect', nodes: collecting }),
	};
	const { selection, selected, bulkBar } = useBulkSelection(bulkSelectionInput);
	const items = located.status === 'ready' ? located.items.map(fromLocatedNode) : [];
	const detailsSubject = pickDetailsSubject({ pickedId: details.pickedId, selected, items, fallback: null });

	useDocumentTitle(title);
	useEscapeKey(details.isOpen && dialog === null, details.close);

	return (
		<>
			<div className="page-header">
				<div className="page-heading">
					<p className="page-eyebrow">{eyebrow}</p>
					<h1 tabIndex={-1} className="page-title">
						{title}
					</h1>
					<p className="page-desc">{description}</p>
				</div>
				<div className="page-actions">
					{headerActions}
					<GroupSelect />
					<ViewModeToggle />
					<DetailsToggle details={details} />
				</div>
			</div>
			{toolbar}
			<div className="page-body" data-details={details.isOpen ? '' : undefined}>
				<div>
					{bulkBar !== null && <BulkBar {...bulkBar} />}
					<DriveItems
						caption={caption}
						listing={toListing(located)}
						actions={actions}
						extraColumns={extraColumns}
						sorting={null}
						selection={selection}
						empty={empty}
						groupBy={groupBy}
					/>
					{after}
				</div>
				{details.isOpen && <DetailsPanel subject={detailsSubject} actions={actions} onClose={details.close} />}
			</div>
			<NodeDialogs dialog={dialog} onClose={() => setDialog(null)} />
		</>
	);
}

function toListing(located: LocatedNodes): DriveItemsListing {
	if (located.status !== 'ready') {
		return located;
	}

	return { ...located, items: located.items.map(fromLocatedNode) };
}
