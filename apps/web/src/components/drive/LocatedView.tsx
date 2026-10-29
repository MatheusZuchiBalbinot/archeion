import { useState, type ReactElement } from 'react';

import ViewModeToggle from '@/components/layout/ViewModeToggle';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useLocatedNodes, type LocatedNodes, type LocatedNodesSource } from '@/hooks/useLocatedNodes';

import BulkBar from './BulkBar';
import { fromLocatedNode } from './driveItem';
import DriveItems, { type DriveItemsListing, type EmptyState } from './DriveItems';
import NodeDialogs from './NodeDialogs';
import { useBulkSelection, type BulkSelectionInput } from './useBulkSelection';
import { useNodeActions, type NodeDialog } from './useNodeActions';

type LocatedViewProps = {
	readonly title: string;
	readonly description: string;
	readonly caption: string;
	readonly source: LocatedNodesSource;
	readonly empty: EmptyState;
};

/**
 * A page of items from any folder (recent, favorites, shared, search results): the same list, grid
 * and actions as a folder, with where each item is.
 */
export default function LocatedView({ title, description, caption, source, empty }: LocatedViewProps): ReactElement {
	const [dialog, setDialog] = useState<NodeDialog | null>(null);
	const actions = useNodeActions(setDialog);
	const located = useLocatedNodes(source);
	const nodes = located.status === 'ready' ? located.items.map((item) => item.node) : [];
	const bulkSelectionInput: BulkSelectionInput = {
		nodes,
		isDialogOpen: dialog !== null,
		onMove: (moving) => setDialog({ type: 'move', nodes: moving }),
	};
	const { selection, bulkBar } = useBulkSelection(bulkSelectionInput);

	useDocumentTitle(title);

	return (
		<>
			<div className="page-header">
				<div className="page-heading">
					<h1 tabIndex={-1} className="page-title">
						{title}
					</h1>
					<p className="page-desc">{description}</p>
				</div>
				<div className="page-actions">
					<ViewModeToggle />
				</div>
			</div>
			{bulkBar !== null && <BulkBar {...bulkBar} />}
			<DriveItems caption={caption} listing={toListing(located)} actions={actions} hasLocation sorting={null} selection={selection} empty={empty} />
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
