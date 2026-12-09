import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';

import type { NodeDto, NodeId } from '@archeion/shared';

import type { RelativeFile } from '@/features/uploads/domain/folderUploadPlan/folderUploadPlan';
import type { UploadDestination } from '@/features/uploads/uploadsContext';
import { useUploadEntries } from '@/features/uploads/useUploadEntries';
import { useLatest } from '@/hooks/useLatest';

import { useBulkActions } from './useBulkActions/useBulkActions';
import { ItemDragContext, type DragTarget, type ItemDrag } from './dragContext';
import DragStatus from './DragStatus';

type ItemDragProviderProps = {
	readonly children: ReactNode;
};

// The browser says the pointer left a folder each time it crosses into one of the folder's own
// parts, right before saying it is over the folder again: a short wait keeps the status from
// flickering between the two.
const LEAVE_GRACE_MS = 80;

export default function ItemDragProvider({ children }: ItemDragProviderProps): ReactElement {
	const [dragged, setDragged] = useState<ReadonlyArray<NodeDto>>([]);
	const [target, setTarget] = useState<DragTarget | null>(null);
	const leaveTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
	const isDragging = dragged.length > 0;
	const actions = useBulkActions();
	const upload = useUploadEntries();
	const bulkActions = useLatest(actions);
	const uploadEntries = useLatest(upload);

	const start = useCallback((nodes: ReadonlyArray<NodeDto>) => setDragged(nodes), []);
	const end = useCallback(() => {
		clearTimeout(leaveTimerRef.current);
		setDragged([]);
		setTarget(null);
	}, []);
	// Called on every move over a folder: the same folder and verdict keep the state as it is.
	const point = useCallback((next: DragTarget) => {
		clearTimeout(leaveTimerRef.current);
		setTarget((current) => (isSameTarget(current, next) ? current : next));
	}, []);
	const leave = useCallback((folderId: NodeId) => {
		clearTimeout(leaveTimerRef.current);
		leaveTimerRef.current = setTimeout(
			() => setTarget((current) => (current?.folderId === folderId ? null : current)),
			LEAVE_GRACE_MS,
		);
	}, []);
	// Stable, reading the latest actions: a drop is rare, the rows that read the context are many.
	const moveInto = useCallback(
		(nodes: ReadonlyArray<NodeDto>, folderId: NodeId) => bulkActions.current.moveAll(nodes, folderId),
		[bulkActions],
	);
	const uploadInto = useCallback(
		(files: ReadonlyArray<RelativeFile<File>>, destination: UploadDestination) =>
			uploadEntries.current(files, destination),
		[uploadEntries],
	);
	const drag = useMemo<ItemDrag>(
		() => ({ dragged, target, start, end, point, leave, moveInto, uploadInto }),
		[dragged, target, start, end, point, leave, moveInto, uploadInto],
	);

	// On the page's root, so the lists can fade what does not take the items while they move.
	useEffect(() => {
		if (!isDragging) {
			return undefined;
		}

		document.documentElement.dataset.draggingItems = '';

		return () => {
			delete document.documentElement.dataset.draggingItems;
		};
	}, [isDragging]);

	useEffect(() => () => clearTimeout(leaveTimerRef.current), []);

	return (
		<ItemDragContext value={drag}>
			{children}
			{isDragging && <DragStatus dragged={dragged} target={target} />}
		</ItemDragContext>
	);
}

function isSameTarget(current: DragTarget | null, next: DragTarget): boolean {
	return current?.folderId === next.folderId && current.verdict === next.verdict;
}
