import { type ReactElement, type ReactNode } from 'react';

import PageHeader from '@/components/ui/pageHeader/PageHeader';
import { STATUS } from '@/constants/archeion';
import DetailsPanel from '@/features/details/detailsPanel/DetailsPanel';
import { pickDetailsSubject } from '@/features/details/detailsSubject/detailsSubject';
import DetailsToggle from '@/features/details/DetailsToggle';
import { useDetailsPanel } from '@/features/details/useDetailsPanel';
import NodeDialogs from '@/features/itemDialogs/nodeDialogs/NodeDialogs';
import type { CollectionRef } from '@/features/items/data/useCollectionItemActions';
import { useLocatedNodes, type LocatedNodes, type LocatedNodesSource } from '@/features/items/data/useLocatedNodes';
import { fromLocatedNode, type ExtraColumn } from '@/features/items/driveItem';
import { NodeActionsContext } from '@/features/items/nodeActionsContext';
import { useNodeActions } from '@/features/items/useNodeActions/useNodeActions';
import { usePageDialog } from '@/features/items/useNodeActions/usePageDialog';
import BulkBar from '@/features/selection/BulkBar';
import { useBulkSelection } from '@/features/selection/useBulkSelection';
import GroupSelect from '@/features/viewMode/GroupSelect';
import { useViewMode } from '@/features/viewMode/viewMode';
import ViewModeToggle from '@/features/viewMode/ViewModeToggle';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useEscapeKey } from '@/hooks/useEscapeKey';

import DriveItems, { type DriveItemsListing, type EmptyState } from './driveItems/DriveItems';

type LocatedViewProps = {
	// The part of the drive the page belongs to, over the title, as the sidebar groups it.
	readonly eyebrow: string;
	readonly title: string;
	readonly description: string;
	readonly caption: string;
	readonly source: LocatedNodesSource;
	readonly empty: () => EmptyState;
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
	const details = useDetailsPanel();
	const { groupBy } = useViewMode();
	const located = useLocatedNodes(source);
	const nodes = located.status === STATUS.ready ? located.items.map((item) => item.node) : [];
	const { dialog, openDialog, closeDialog } = usePageDialog({ items: nodes, claimsUnowned: true });
	const hasMorePages = located.status === STATUS.ready && located.hasMore;
	const actions = useNodeActions({
		openDialog,
		showDetails: details.show,
		items: nodes,
		collection,
		hasMoreItems: hasMorePages,
	});
	const { selection, selected, bulkBar } = useBulkSelection({
		nodes,
		isDialogOpen: dialog !== null || details.isOpen,
		onMove: (moving) => openDialog({ type: 'move', nodes: moving }),
		onCollect: (collecting) => openDialog({ type: 'collect', nodes: collecting }),
		loadAll: hasMorePages ? loadAllIds : null,
	});
	const items = located.status === STATUS.ready ? located.items.map(fromLocatedNode) : [];
	const detailsSubject = pickDetailsSubject({ pickedId: details.pickedId, selected, items, fallback: null });

	useDocumentTitle(title);
	useEscapeKey(details.isOpen && dialog === null, details.close);

	async function loadAllIds(): Promise<ReadonlyArray<string>> {
		const all = located.status === STATUS.ready ? await located.loadAll() : [];

		return all.map((item) => item.node.id);
	}

	return (
		<NodeActionsContext value={actions}>
			<>
				<PageHeader
					eyebrow={eyebrow}
					title={title}
					description={description}
					actions={
						<>
							{headerActions}
							<GroupSelect />
							<ViewModeToggle />
							<DetailsToggle details={details} />
						</>
					}
				/>
				{toolbar}
				<div className="page-body" data-details={details.isOpen ? '' : undefined}>
					<div>
						{bulkBar !== null && <BulkBar {...bulkBar} />}
						<DriveItems
							caption={caption}
							listing={toListing(located)}
							extraColumns={extraColumns}
							sorting={null}
							selection={selection}
							empty={empty}
							groupBy={groupBy}
						/>
						{after}
					</div>
					{details.isOpen && <DetailsPanel subject={detailsSubject} onClose={details.close} />}
				</div>
				<NodeDialogs dialog={dialog} onClose={closeDialog} />
			</>
		</NodeActionsContext>
	);
}

function toListing(located: LocatedNodes): DriveItemsListing {
	if (located.status !== STATUS.ready) {
		return located;
	}

	return { ...located, items: located.items.map(fromLocatedNode) };
}
